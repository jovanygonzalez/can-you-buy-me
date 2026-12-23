# Autenticación: resumen

El acceso es solo con proveedores OAuth (Google; Apple pendiente). El navegador obtiene un `id_token` del proveedor y lo cambia por un JWT propio con `AuthService.LoginWithProvider`.

El detalle está en [AUTH_IMPLEMENTATION.md](AUTH_IMPLEMENTATION.md).
