import type { FailureKind } from "@/lib/grpc/errors";
import { defaultCountry, type Country } from "@/lib/market";

/**
 * Textos del recorrido que existe en más de un país: encabezado, catálogo y
 * página de la pieza. Las páginas que solo existen en México tienen los suyos.
 */
const es = {
  nav: {
    label: "Principal",
    auctions: "Subastas",
    how: "Cómo funciona",
    sell: "Vender",
    signIn: "Entrar",
    account: "Mi cuenta",
    purchases: "Mis compras",
    signOut: "Cerrar sesión",
  },
  switcher: {
    trigger: "Cambiar de subasta. Ahora: ",
    question: "¿Qué subasta quieres ver?",
    sameAccount: "Tu cuenta es la misma en todos los países.",
  },
  close: "Cerrar",
  status: {
    live: "En vivo",
    upcoming: "Próxima",
    closed: "Cerrada",
    closesIn: "Cierra en",
    closesToday: "Cierra hoy",
    closesOn: (date: string) => `Cierra ${date}`,
    opensOn: (date: string) => `Abre ${date}`,
    endedAt: (time: string) => `Terminó a las ${time}`,
  },
  catalog: {
    heading: "Subasta de México",
    terms: "Se paga en pesos mexicanos y se entrega en México.",
    description:
      "Una pieza a la vez, en vivo. Mira la subasta actual y el precio final de las piezas anteriores.",
    enter: "Entrar a la subasta",
    viewPiece: "Ver la pieza",
    noneTitle: "Por ahora no hay subasta abierta",
    noneBody: "La próxima pieza se anuncia en esta página.",
  },
  countdown: {
    opensIn: "Abre en",
    days: "días",
    hours: "horas",
    minutes: "minutos",
    seconds: "segundos",
  },
  timeAgo: {
    now: "Hace un momento",
    minutes: (count: number) => `Hace ${count} min`,
    hours: (count: number) => `Hace ${count} h`,
    yesterday: "Ayer",
    days: (count: number) => `Hace ${count} días`,
  },
  piece: {
    turn: "Girar",
    specs: "Ficha de la pieza",
    before: "Antes de pujar",
    payTitle: "Solo pagas si ganas",
    payBody:
      "Guardamos tu tarjeta para validar tu puja. El cobro se hace después del cierre.",
    commitTitle: "Tu puja es un compromiso",
    commitBody: "Si nadie la supera, la pieza es tuya al precio que ofreciste.",
  },
  bid: {
    card: "Pujas",
    spinning: "La pieza en giro",
    opening: "Precio de salida",
    current: "Puja actual",
    final: "Precio final",
    winning: "Vas ganando",
    outbid: "Te superaron",
    won: "Ganaste esta pieza",
    leading: (name: string) => `${name} va ganando`,
    wonBy: (name: string) => `Ganó ${name}`,
    bidder: (bidder: number) => `Postor ${bidder}`,
    you: "Tú",
    notOpen: "Todavía no se puede pujar",
    noBids: "Todavía no hay pujas",
    endedWithoutBids: "Terminó sin pujas",
    afterWin: "Cobraremos a tu tarjeta y te avisaremos del envío",
    afterLoss: "Gracias por participar. No se cobró nada a tu tarjeta",
    extended: "Se agregó tiempo por una nueva puja",
    finalMinutes: "Cada nueva puja regresa el reloj a 2:00",
    myPurchase: "Ver mi compra",
    upcoming: "Ver próximas subastas",
    raiseBy: "Cuánto subir",
    other: "Otro",
    backToRaises: "Volver a los montos rápidos",
    field: "Tu puja en pesos",
    type: "Escribe tu puja",
    place: (price: string) => `Pujar ${price}`,
    raiseTo: (price: string) => `Subir mi puja a ${price}`,
    from: (price: string) => `Puedes pujar desde ${price}`,
    tooLow: (price: string) => `Tu puja debe ser de ${price} o más`,
    confirm: (price: string) => `¿Pujar ${price}?`,
    times: (times: string) => `Es ${times} veces la puja actual`,
    fix: "Corregir",
    confirmYes: "Sí, pujar",
    peopleBidding: (count: number) => `${count} personas pujando`,
    peopleBid: (count: number) => `${count} personas pujaron`,
    showAll: (count: number) => `Ver las ${count} pujas`,
    showLess: "Ver menos",
    history: "Pujas, de la más reciente a la primera",
  },
  connection: {
    loading: "Cargando el precio",
    failed: "No pudimos cargar el precio. Seguimos intentando",
    lost: "Reconectando. El precio puede haber cambiado",
    restored: "Conexión de vuelta. Precio al día",
  },
  /** Card de puja sin precio. */
  noPrice: {
    unread: {
      label: "Sin precio",
      title: "No pudimos cargar el precio",
      connection: "Seguimos intentando. Revisa tu conexión.",
      server: "Seguimos intentando. La falla es nuestra.",
      action: "Intentar ahora",
    },
    missing: {
      label: "No disponible",
      title: "Esta subasta no está disponible",
      body: "No encontramos su precio. Puedes seguir leyendo sobre la pieza.",
      action: "Ver subastas",
    },
  },
  rejected: {
    outpaced: {
      title: "Alguien pujó antes que tú",
      detail: (price: string) => `Tu puja no entró. Ahora va en ${price}.`,
    },
    closed: {
      title: "La subasta no está abierta",
      detail: () => "Tu puja no entró y no se cobró nada.",
    },
    session: {
      title: "Tu sesión terminó",
      detail: () => "Tu puja no entró. Puja otra vez para volver a entrar.",
    },
    removed: {
      title: "Esta cuenta ya no existe",
      detail: () => "Tu puja no entró. Para pujar, entra con otra cuenta.",
    },
    failed: {
      title: "No pudimos confirmar tu puja",
      detail: () => "Revisa si vas ganando antes de intentar otra vez.",
    },
  },
  address: {
    title: "Esta pieza se entrega en México",
    body: "Para pujar necesitas una dirección en México. Para solo mirar, no.",
    add: "Agregar dirección en México",
    otherAuction: "Ver la subasta de Brasil",
    formTitle: "Tu dirección en México",
    question: "¿A dónde la enviamos?",
    save: "Guardar dirección",
    saving: "Guardando…",
    saveError: "No pudimos guardar tu dirección.",
    shipped: "Esta compra ya salió y su dirección no se puede cambiar.",
    cancel: "Cancelar",
  },
  failure: {
    offline: "Revisa tu conexión e inténtalo de nuevo.",
    timeout: "Tardó demasiado. Revisa tu conexión e inténtalo de nuevo.",
    server: "La falla es nuestra. Inténtalo de nuevo en un momento.",
    retry: "Intentar de nuevo",
    retrying: "Intentando…",
    crashed: "Esta parte de la página falló",
  },
  notFound: {
    title: "Esta página no existe",
    body: "Puede que el enlace esté incompleto o que la página haya cambiado de lugar.",
    auctions: "Ver subastas",
    home: "Ir al inicio",
  },
};

export type Messages = typeof es;

const pt: Messages = {
  nav: {
    label: "Principal",
    auctions: "Leilões",
    how: "Como funciona",
    sell: "Vender",
    signIn: "Entrar",
    account: "Minha conta",
    purchases: "Minhas compras",
    signOut: "Sair",
  },
  switcher: {
    trigger: "Mudar de leilão. Agora: ",
    question: "Qual leilão você quer ver?",
    sameAccount: "Sua conta é a mesma em todos os países.",
  },
  close: "Fechar",
  status: {
    live: "Ao vivo",
    upcoming: "Próximo",
    closed: "Encerrado",
    closesIn: "Encerra em",
    closesToday: "Encerra hoje",
    closesOn: (date) => `Encerra ${date}`,
    opensOn: (date) => `Abre ${date}`,
    endedAt: (time) => `Terminou às ${time}`,
  },
  catalog: {
    heading: "Leilão do Brasil",
    terms: "O pagamento é em reais e a entrega é no Brasil.",
    description:
      "Uma peça por vez, ao vivo. Veja o leilão atual, com pagamento em reais e entrega no Brasil.",
    enter: "Entrar no leilão",
    viewPiece: "Ver a peça",
    noneTitle: "Não há leilão aberto no momento",
    noneBody: "A próxima peça será anunciada nesta página.",
  },
  countdown: {
    opensIn: "Abre em",
    days: "dias",
    hours: "horas",
    minutes: "minutos",
    seconds: "segundos",
  },
  timeAgo: {
    now: "Agora mesmo",
    minutes: (count) => `Há ${count} min`,
    hours: (count) => `Há ${count} h`,
    yesterday: "Ontem",
    days: (count) => `Há ${count} dias`,
  },
  piece: {
    turn: "Girar",
    specs: "Ficha da peça",
    before: "Antes de dar um lance",
    payTitle: "Você só paga se ganhar",
    payBody:
      "Guardamos seu cartão para validar seu lance. A cobrança é feita depois do encerramento.",
    commitTitle: "Seu lance é um compromisso",
    commitBody:
      "Se ninguém superar, a peça é sua pelo preço que você ofereceu.",
  },
  bid: {
    card: "Lances",
    spinning: "A peça girando",
    opening: "Lance inicial",
    current: "Lance atual",
    final: "Preço final",
    winning: "Você está ganhando",
    outbid: "Seu lance foi superado",
    won: "Você ganhou esta peça",
    leading: (name) => `${name} está ganhando`,
    wonBy: (name) => `${name} ganhou`,
    bidder: (bidder) => `Participante ${bidder}`,
    you: "Você",
    notOpen: "Ainda não é possível dar lances",
    noBids: "Ainda não há lances",
    endedWithoutBids: "Terminou sem lances",
    afterWin: "Vamos cobrar no seu cartão e avisar sobre o envio",
    afterLoss: "Obrigado por participar. Nada foi cobrado no seu cartão",
    extended: "O tempo aumentou por causa de um novo lance",
    finalMinutes: "Cada novo lance volta o relógio para 2:00",
    myPurchase: "Ver minha compra",
    upcoming: "Ver próximos leilões",
    raiseBy: "Quanto aumentar",
    other: "Outro",
    backToRaises: "Voltar aos valores rápidos",
    field: "Seu lance em reais",
    type: "Digite seu lance",
    place: (price) => `Dar lance de ${price}`,
    raiseTo: (price) => `Aumentar para ${price}`,
    from: (price) => `Você pode dar lances a partir de ${price}`,
    tooLow: (price) => `Seu lance deve ser de ${price} ou mais`,
    confirm: (price) => `Dar lance de ${price}?`,
    times: (times) => `É ${times} vezes o lance atual`,
    fix: "Corrigir",
    confirmYes: "Sim, dar lance",
    peopleBidding: (count) => `${count} pessoas participando`,
    peopleBid: (count) => `${count} pessoas participaram`,
    showAll: (count) => `Ver os ${count} lances`,
    showLess: "Ver menos",
    history: "Lances, do mais recente ao primeiro",
  },
  connection: {
    loading: "Carregando o preço",
    failed: "Não foi possível carregar o preço. Continuamos tentando",
    lost: "Reconectando. O preço pode ter mudado",
    restored: "Conexão de volta. Preço atualizado",
  },
  noPrice: {
    unread: {
      label: "Sem preço",
      title: "Não foi possível carregar o preço",
      connection: "Continuamos tentando. Verifique sua conexão.",
      server: "Continuamos tentando. A falha é nossa.",
      action: "Tentar agora",
    },
    missing: {
      label: "Indisponível",
      title: "Este leilão não está disponível",
      body: "Não encontramos o preço. Você pode continuar lendo sobre a peça.",
      action: "Ver leilões",
    },
  },
  rejected: {
    outpaced: {
      title: "Alguém deu um lance antes de você",
      detail: (price) => `Seu lance não entrou. Agora está em ${price}.`,
    },
    closed: {
      title: "O leilão não está aberto",
      detail: () => "Seu lance não entrou e nada foi cobrado.",
    },
    session: {
      title: "Sua sessão terminou",
      detail: () => "Seu lance não entrou. Dê o lance de novo para entrar.",
    },
    removed: {
      title: "Esta conta não existe mais",
      detail: () =>
        "Seu lance não entrou. Para dar lances, entre com outra conta.",
    },
    failed: {
      title: "Não foi possível confirmar seu lance",
      detail: () => "Veja se você está ganhando antes de tentar de novo.",
    },
  },
  address: {
    title: "Esta peça é entregue no Brasil",
    body: "Para dar lances, você precisa de um endereço no Brasil. Para só olhar, não precisa.",
    add: "Adicionar endereço no Brasil",
    otherAuction: "Ver o leilão do México",
    formTitle: "Seu endereço no Brasil",
    question: "Para onde enviamos?",
    save: "Salvar endereço",
    saving: "Salvando…",
    saveError: "Não foi possível salvar seu endereço.",
    shipped: "Esta compra já saiu e o endereço não pode mais ser alterado.",
    cancel: "Cancelar",
  },
  failure: {
    offline: "Verifique sua conexão e tente de novo.",
    timeout: "Demorou demais. Verifique sua conexão e tente de novo.",
    server: "A falha é nossa. Tente de novo em um momento.",
    retry: "Tentar de novo",
    retrying: "Tentando…",
    crashed: "Esta parte da página falhou",
  },
  notFound: {
    title: "Esta página não existe",
    body: "O link pode estar incompleto ou a página pode ter mudado de lugar.",
    auctions: "Ver leilões",
    home: "Ir para o início",
  },
};

export const messages: Record<Country, Messages> = { MX: es, BR: pt };

/** Qué hacer después de un error, según de quién es la falla. */
export function failureText(
  kind: FailureKind,
  country: Country = defaultCountry,
): string {
  const { failure } = messages[country];
  return kind === "offline" || kind === "timeout"
    ? failure[kind]
    : failure.server;
}
