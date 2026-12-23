export interface Faq {
  question: string;
  answer: string;
  /** Le falta un dato entre corchetes: no se publica hasta llenarlo. */
  pending?: boolean;
}

const all: Faq[] = [
  {
    question: "¿Hay comisión además de la puja?",
    answer: "No. Pagas tu puja y el envío asegurado.",
  },
  {
    question: "¿Cuánto cuesta el envío?",
    // Cuando la página de la pieza muestre el envío, agregar: "Lo ves en la
    // página de cada pieza antes de pujar."
    answer:
      "Depende del tamaño, el peso y el destino. El de la máscara del ejemplo es de $480.",
  },
  {
    question: "¿Puedo cancelar una puja?",
    answer:
      "No. Los demás postores deciden con base en ella. Por eso te pedimos confirmar los montos muy altos.",
  },
  {
    question: "¿Qué pasa si gano y mi tarjeta rechaza el cobro?",
    answer:
      "Te escribimos para que uses otra tarjeta. Tienes [plazo] para hacerlo; después, la pieza puede volver a subasta.",
    pending: true,
  },
  {
    question: "¿Quién vende las piezas y quién las revisa?",
    answer:
      "Las venden personas y talleres que nos mandan fotos y la historia de su pieza. [Definir quién las revisa y qué comprueba]",
    pending: true,
  },
  {
    question: "¿Cuánto tarda en llegar?",
    answer:
      "[Plazo] días hábiles desde el pago. En Mis compras ves la guía y la fecha estimada.",
    pending: true,
  },
  {
    question: "¿Qué hago si llega dañada?",
    answer:
      "El envío va asegurado. Toma fotos del empaque y de la pieza, y elige Reportar un problema en Mis compras dentro de [plazo].",
    pending: true,
  },
  {
    question: "¿Puedo devolver una pieza?",
    answer: "[Definir la política de devoluciones con un abogado]",
    pending: true,
  },
];

export const faqs = all.filter((faq) => !faq.pending);
