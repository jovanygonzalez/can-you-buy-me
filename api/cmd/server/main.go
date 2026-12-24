package main

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/joho/godotenv"
	"google.golang.org/grpc"
	"google.golang.org/grpc/reflection"

	db "github.com/can-you-buy-me/db/sqlc"
	"github.com/can-you-buy-me/internal/auction"
	"github.com/can-you-buy-me/internal/auth"
	"github.com/can-you-buy-me/internal/database"
	grpcpkg "github.com/can-you-buy-me/internal/grpc"
	"github.com/can-you-buy-me/internal/handlers"
	"github.com/can-you-buy-me/internal/messaging"
	"github.com/can-you-buy-me/internal/middleware"
	"github.com/can-you-buy-me/internal/payment"
	"github.com/can-you-buy-me/internal/security"
	"github.com/can-you-buy-me/internal/webhook"
	accountpb "github.com/can-you-buy-me/pkg/gen/account/v1"
	auctionpb "github.com/can-you-buy-me/pkg/gen/auction/v1"
	authpb "github.com/can-you-buy-me/pkg/gen/auth/v1"
	healthpb "github.com/can-you-buy-me/pkg/gen/health/v1"
	paymentpb "github.com/can-you-buy-me/pkg/gen/payment/v1"
	profilepb "github.com/can-you-buy-me/pkg/gen/profile/v1"
	purchasepb "github.com/can-you-buy-me/pkg/gen/purchase/v1"
)

func main() {
	// Cargar variables de entorno desde .env
	_ = godotenv.Load()

	logger := slog.New(slog.NewTextHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	slog.Info("Starting Can You Buy Me API Server...")

	// Verificar configuración de Stripe (puede ser nil si no está configurada)
	var stripeClient *payment.StripeClient
	client, err := payment.NewStripeClient()
	if err != nil {
		slog.Warn("Stripe not configured (STRIPE_API_KEY not set or invalid)", "error", err)
		slog.Warn("Payment features will be disabled")
	} else {
		// Verificar conectividad con Stripe
		account, err := client.VerifyConnection()
		if err != nil {
			slog.Error("Failed to verify Stripe connection", "error", err)
			os.Exit(1)
		}

		stripeClient = client
		mode := stripeClient.GetMode()
		slog.Info("Stripe connection verified",
			"mode", mode,
			"account_id", account.ID,
			"account_email", account.Email,
			"account_name", account.Settings.Dashboard.DisplayName,
		)
	}

	// Conectar a PostgreSQL
	dbConn, err := database.New()
	if err != nil {
		slog.Error("Failed to connect to database", "error", err)
		os.Exit(1)
	}
	defer dbConn.Close()

	slog.Info("Database connection established",
		"host", getEnvOrDefault("DB_HOST", "localhost"),
		"port", getEnvOrDefault("DB_PORT", "5435"),
		"name", getEnvOrDefault("DB_NAME", "auction_db"),
	)

	// Configurar servidor gRPC
	grpcConfig := &grpcpkg.ServerConfig{
		GRPCPort:   getEnvOrDefault("GRPC_PORT", "50051"),
		HTTPPort:   getEnvOrDefault("HTTP_PORT", "8070"),
		MaxMsgSize: 10 * 1024 * 1024, // 10 MiB
	}

	slog.Info("Server configuration",
		"grpc_port", grpcConfig.GRPCPort,
		"http_port", grpcConfig.HTTPPort,
	)

	// Crear JWT manager (falla en producción si no hay JWT_SECRET)
	jwtManager, err := security.NewJWTManager()
	if err != nil {
		slog.Error("Failed to initialize JWT manager", "error", err)
		os.Exit(1)
	}

	// Crear servidor gRPC con AuthInterceptor cableado
	grpcServer, grpcListener, err := grpcpkg.NewGRPCServer(
		grpcConfig,
		grpc.ChainUnaryInterceptor(
			middleware.AuthInterceptor(jwtManager),
		),
	)
	if err != nil {
		slog.Error("Failed to create gRPC server", "error", err)
		os.Exit(1)
	}

	// Crear queries para base de datos (generado por sqlc)
	queries := db.New(dbConn)

	// NATS solo lleva los avisos en vivo; si se cae, las pujas siguen y la
	// conexión se reintenta sola.
	natsURL := getEnvOrDefault("NATS_URL", "nats://localhost:4222")
	natsClient, err := messaging.New(natsURL)
	if err != nil {
		slog.Error("Invalid NATS configuration", "error", err)
		os.Exit(1)
	}
	defer natsClient.Close()

	// Motor de pujas. La primera revisión va antes de recibir tráfico: si el
	// servidor estuvo caído, da 2 minutos a lo que estaba por cerrar.
	auctionService := auction.NewService(dbConn.Pool, natsClient)
	if os.Getenv("SIMULATE_PAYMENTS") == "true" {
		if os.Getenv("ENVIRONMENT") == "production" {
			slog.Error("SIMULATE_PAYMENTS cannot be used in production")
			os.Exit(1)
		}
		auctionService.SimulatePayments = true
		slog.Warn("SIMULATE_PAYMENTS is on: won auctions are marked as paid without charging")
	}
	closer := auction.NewCloser(auctionService)
	closerCtx, stopCloser := context.WithCancel(context.Background())
	defer stopCloser()
	if err := closer.Tick(closerCtx); err != nil {
		slog.Error("Failed to check auctions at startup (run make db-up?)", "error", err)
		os.Exit(1)
	}
	go closer.Run(closerCtx)

	// Registrar servicios gRPC
	healthHandler := handlers.NewHealthHandler()
	healthpb.RegisterHealthServiceServer(grpcServer, healthHandler)

	// Construir los verificadores de proveedores OAuth. Sin su Client ID, un
	// proveedor queda deshabilitado.
	verifiers := map[string]auth.ProviderVerifier{}
	if googleClientID := getEnvOrDefault("GOOGLE_CLIENT_ID", ""); googleClientID != "" {
		verifiers["google"] = auth.NewGoogleVerifier(googleClientID)
		slog.Info("Google OAuth verifier enabled")
	} else {
		slog.Warn("GOOGLE_CLIENT_ID not set — Google login disabled")
	}
	if appleClientID := getEnvOrDefault("APPLE_CLIENT_ID", ""); appleClientID != "" {
		verifiers["apple"] = auth.NewAppleVerifier(appleClientID)
		slog.Info("Apple OAuth verifier enabled")
	} else {
		slog.Warn("APPLE_CLIENT_ID not set — Apple login disabled")
	}

	// Registrar AuthService
	authHandler := handlers.NewAuthHandler(dbConn.Pool, queries, jwtManager, verifiers)
	authpb.RegisterAuthServiceServer(grpcServer, authHandler)
	slog.Info("Auth service registered")

	// Registrar AccountService
	accountpb.RegisterAccountServiceServer(grpcServer, handlers.NewAccountHandler(queries))
	slog.Info("Account service registered")

	// Registrar PurchaseService
	purchasepb.RegisterPurchaseServiceServer(grpcServer, handlers.NewPurchaseHandler(dbConn.Pool, queries))
	slog.Info("Purchase service registered")

	// Registrar ProfileService
	profilepb.RegisterProfileServiceServer(grpcServer, handlers.NewProfileHandler(queries))
	slog.Info("Profile service registered")

	// Registrar PaymentService (solo si Stripe está configurado)
	if stripeClient != nil {
		paymentHandler := handlers.NewPaymentHandler(queries, stripeClient)
		paymentpb.RegisterPaymentServiceServer(grpcServer, paymentHandler)
		slog.Info("Payment service registered")
	} else {
		slog.Warn("Payment service disabled (Stripe not configured)")
	}

	// Registrar AuctionService
	auctionHandler := handlers.NewAuctionHandler(queries, auctionService)
	auctionpb.RegisterAuctionServiceServer(grpcServer, auctionHandler)
	slog.Info("Auction service registered")

	// Registrar reflexión para herramientas como grpcurl
	reflection.Register(grpcServer)

	// Iniciar servidor gRPC en goroutine
	go func() {
		slog.Info("gRPC server listening", "port", grpcConfig.GRPCPort)
		if err := grpcServer.Serve(grpcListener); err != nil {
			slog.Error("gRPC server failed", "error", err)
		}
	}()

	// Crear handler gRPC-Web (sin Envoy)
	grpcWebHandler := grpcpkg.NewGRPCWebHandler(grpcServer)

	// Crear servidor HTTP que sirve gRPC-Web y webhooks
	httpMux := http.NewServeMux()

	// Health check HTTP simple
	httpMux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"ok"}`))
	})

	// Registrar webhook de Stripe (si está configurado)
	webhookHandler, err := webhook.NewStripeWebhookHandler()
	if err != nil {
		slog.Warn("Stripe webhook disabled (STRIPE_WEBHOOK_SECRET not set)", "error", err)
	} else {
		httpMux.HandleFunc("/webhooks/stripe", webhookHandler.Handle)
		slog.Info("Stripe webhook endpoint registered", "path", "/webhooks/stripe")
	}

	// Operación manual de subastas (solo si hay token)
	if adminToken := os.Getenv("ADMIN_TOKEN"); adminToken != "" {
		handlers.NewAdminHandler(auctionService, adminToken).Register(httpMux)
		slog.Info("Admin endpoints registered", "path", "/admin/*")
	} else {
		slog.Warn("ADMIN_TOKEN not set — admin endpoints disabled")
	}

	// Ruta para gRPC-Web (catch-all, debe ir al final)
	httpMux.Handle("/", grpcWebHandler)

	httpServer := &http.Server{
		Addr:         fmt.Sprintf(":%s", grpcConfig.HTTPPort),
		Handler:      httpMux,
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
	}

	// Iniciar servidor HTTP en goroutine
	go func() {
		slog.Info("HTTP/gRPC-Web server listening", "port", grpcConfig.HTTPPort)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("HTTP server failed", "error", err)
		}
	}()

	// Health check de prueba
	time.Sleep(500 * time.Millisecond)
	testHealthCheck(grpcConfig.HTTPPort)

	// Graceful shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	slog.Info("Shutting down servers...")

	// Shutdown HTTP server
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(ctx); err != nil {
		slog.Error("HTTP server shutdown error", "error", err)
	}

	// Stop gRPC server
	grpcServer.GracefulStop()

	slog.Info("Servers stopped successfully")
}

func testHealthCheck(httpPort string) {
	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Get(fmt.Sprintf("http://localhost:%s/health", httpPort))
	if err != nil {
		slog.Warn("Health check test failed", "error", err)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusOK {
		slog.Info("Health check successful")
	} else {
		slog.Warn("Health check returned non-OK status", "status", resp.StatusCode)
	}
}

func getEnvOrDefault(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}
