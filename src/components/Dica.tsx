/**
 * Ajuda "💡" que abre ao clicar. Use no topo de toda tela e em todo campo que exige configuração.
 * Discreta: uma linha de texto; aberta, vira um bloco de leitura com régua à esquerda.
 * Sem JavaScript: funciona com <details>, inclusive no celular.
 */
export function Dica({ titulo, children, aberta = false }: { titulo: string; children: React.ReactNode; aberta?: boolean }) {
  return (
    <details open={aberta} className="group text-sm text-tinta-2">
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-full py-1 pr-3 select-none hover:text-tinta [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="grayscale-[.2]">💡</span>
        <span className="underline decoration-linha decoration-1 underline-offset-4 group-open:no-underline">{titulo}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-apagado transition-transform group-open:rotate-180" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <div className="mt-2 mb-1 max-w-[68ch] space-y-2 border-l-2 border-lance/60 pl-4 leading-relaxed text-tinta-2 [&_b]:font-medium [&_b]:text-tinta [&_li]:ml-4 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ul]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
    </details>
  );
}
