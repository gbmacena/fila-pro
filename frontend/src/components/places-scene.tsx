/* Prédio em corte: três lugares, cada um com a sua tela. Figuras no traço dos pictogramas de placa. */

const INK = "var(--tinta)";
const PAPER = "var(--papel)";
const SIGN = "var(--placa)";

interface FigureProps {
  x: number;
  y: number;
  /* 1 olha para a direita, -1 para a esquerda */
  dir?: 1 | -1;
  ticket?: string;
}

function Ticket({ x, y, code }: { x: number; y: number; code: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x="-25"
        y="-15"
        width="50"
        height="28"
        fill={PAPER}
        stroke={INK}
        strokeWidth="3"
      />
      <text y="6" textAnchor="middle" fontSize="17" fontWeight="900" fill={INK}>
        {code}
      </text>
    </g>
  );
}

function Standing({ x, y, dir = 1, ticket }: FigureProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        transform={`scale(${dir} 1)`}
        stroke={INK}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <circle cy="-158" r="18" fill={INK} stroke="none" />
        <path d="M0-114v36" strokeWidth="38" />
        <path d="M-10-74v66M10-74v66" strokeWidth="16" />
        <path d="M-23-116l-5 48" strokeWidth="12" />
        {ticket ? (
          <path d="M22-116l22 20 14-34" strokeWidth="12" />
        ) : (
          <path d="M23-116l5 48" strokeWidth="12" />
        )}
      </g>
      {ticket && <Ticket x={60 * dir} y={-146} code={ticket} />}
    </g>
  );
}

function Behind({ x, y, dir = 1 }: FigureProps) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${dir} 1)`}
      stroke={INK}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <circle cy="-158" r="18" fill={INK} stroke="none" />
      <path d="M0-114v50" strokeWidth="38" />
      <path d="M18-114l16 22 22-2" strokeWidth="12" />
    </g>
  );
}

function Seated({ x, y, dir = 1, ticket }: FigureProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        transform={`scale(${dir} 1)`}
        stroke={INK}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <circle cx="2" cy="-134" r="18" fill={INK} stroke="none" />
        <path d="M0-93v34" strokeWidth="34" />
        <path d="M2-50h42" strokeWidth="19" />
        <path d="M46-48v40" strokeWidth="16" />
        <path d="M48-7h11" strokeWidth="14" />
        <path d="M8-98l18 24 20-6" strokeWidth="11" />
        <path d="M-24-92v56h44M-20-36v34M20-36v34" strokeWidth="6" />
      </g>
      {ticket && <Ticket x={62 * dir} y={-92} code={ticket} />}
    </g>
  );
}

function Tv({
  x,
  y,
  code,
  calling,
}: {
  x: number;
  y: number;
  code: string;
  calling?: boolean;
}) {
  const next = [1, 2, 3].map(
    (i) => `A${String(Number(code.slice(1)) + i).padStart(3, "0")}`,
  );
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M60 0v${-y}M160 0v${-y}`} stroke={INK} strokeWidth="6" />
      <rect width="220" height="138" fill={INK} />
      <rect x="8" y="8" width="204" height="88" fill={calling ? INK : SIGN} />
      <text
        x="110"
        y="79"
        textAnchor="middle"
        fontSize="74"
        fontWeight="900"
        fill={calling ? SIGN : INK}
      >
        {code}
      </text>
      {calling && <path d="M8 98h204" stroke={SIGN} strokeWidth="3" />}
      {next.map((item, i) => (
        <g key={item} transform={`translate(${8 + i * 69} 103)`}>
          <rect width="66" height="27" fill={PAPER} />
          <text
            x="33"
            y="20"
            textAnchor="middle"
            fontSize="19"
            fontWeight="900"
            fill={INK}
          >
            {item}
          </text>
        </g>
      ))}
    </g>
  );
}

function Room({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <svg
      viewBox="0 0 480 388"
      role="img"
      aria-label={label}
      fontFamily="var(--font-overpass)"
    >
      {children}
    </svg>
  );
}

export function RestaurantRoom() {
  return (
    <Room label="Restaurante: a tela chama a senha A018 e a pessoa vai buscar o pedido">
      <Tv x={20} y={34} code="A018" calling />
      {/* luminária e mesa */}
      <path d="M372 0v92" stroke={INK} strokeWidth="5" />
      <path d="M332 124a40 36 0 0 1 80 0z" fill={INK} />
      <Behind x={56} y={384} />
      <path d="M-4 292h142v106H-4z" fill={INK} />
      <path
        d="M92 286a26 24 0 0 1 52 0z"
        fill={INK}
        transform="translate(-14 0)"
      />
      <circle cx="104" cy="260" r="4" fill={INK} />
      <Standing x={206} y={386} dir={-1} ticket="A018" />
      <Seated x={298} y={386} />
      <Seated x={446} y={386} dir={-1} />
      <path
        d="M331 300h82M372 304v80"
        stroke={INK}
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        d="M340 292h22M382 292h22"
        stroke={PAPER}
        strokeWidth="7"
        strokeLinecap="round"
      />
    </Room>
  );
}

export function ClinicRoom() {
  return (
    <Room label="Clínica: a tela mostra a senha A042 e duas pessoas esperam">
      <Tv x={130} y={34} code="A042" />
      <path d="M52 56h22v22h22v22H74v22H52v-22H30V78h22z" fill={INK} />
      <Seated x={56} y={386} ticket="A043" />
      <Seated x={208} y={386} ticket="A044" />
      <Behind x={440} y={384} dir={-1} />
      <path d="M356 300h130v98H356z" fill={INK} />
      <path d="M368 296v-34h34v34z" fill={INK} />
    </Room>
  );
}

export function WorkshopRoom() {
  return (
    <Room label="Oficina: um carro no elevador, a tela mostra a senha A007 e uma pessoa espera com a A008">
      <Tv x={244} y={34} code="A007" />
      {/* carro no elevador */}
      <g transform="translate(0 -52)">
        <path
          d="M18 196c0-14 8-20 24-22l26-34c5-7 10-9 19-9h54c9 0 15 3 21 10l24 31c22 2 32 9 32 24v18H18z"
          fill={INK}
        />
        <path d="M76 170l17-23h18v23zM121 170v-23h20l18 23z" fill={SIGN} />
        <circle
          cx="66"
          cy="216"
          r="21"
          fill={INK}
          stroke={SIGN}
          strokeWidth="6"
        />
        <circle
          cx="170"
          cy="216"
          r="21"
          fill={INK}
          stroke={SIGN}
          strokeWidth="6"
        />
        <path
          d="M24 244h190"
          stroke={INK}
          strokeWidth="10"
          strokeLinecap="round"
        />
      </g>
      <path d="M34 194v192" stroke={INK} strokeWidth="14" />
      <Standing x={136} y={386} />
      <path
        d="M164 316l34-32"
        stroke={INK}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M194 272a14 14 0 1 0 18 18"
        stroke={INK}
        strokeWidth="8"
        fill="none"
        strokeLinecap="round"
      />
      <Seated x={296} y={386} ticket="A008" />
      <Standing x={438} y={386} dir={-1} />
    </Room>
  );
}
