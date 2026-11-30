/** Logo do FinTrack: um gráfico subindo dentro de um quadrado verde-água. */
export function Marca({ tamanho = "normal" }: { tamanho?: "normal" | "grande" }) {
  return (
    <span className={`marca marca-${tamanho}`}>
      <svg viewBox="0 0 32 32" aria-hidden="true" className="marca-icone">
        <rect width="32" height="32" rx="9" fill="var(--verde-agua)" />
        <path d="M7 21l6-6 4 4 8-9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="25" cy="10" r="2.4" fill="#fff" />
      </svg>
      <span>
        Fin<strong>Track</strong>
      </span>
    </span>
  );
}
