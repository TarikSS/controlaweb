/**
 * Ajuda "💡" que abre ao clicar. Use no topo de toda tela e em todo campo que exige configuração.
 * Sem JavaScript: funciona com <details>, inclusive no celular.
 */
export function Dica({ titulo, children, aberta = false }: { titulo: string; children: React.ReactNode; aberta?: boolean }) {
  return (
    <details open={aberta} className="group rounded-lg border-l-4 border-lance bg-lance-clara/70 text-sm text-tinta">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 select-none [&::-webkit-details-marker]:hidden">
        <span aria-hidden>💡</span>
        <span className="font-semibold">{titulo}</span>
        <span className="ml-auto shrink-0 text-xs font-medium text-tinta-2 underline decoration-lance decoration-2 underline-offset-4 group-open:hidden">ver como fazer</span>
        <span className="ml-auto hidden shrink-0 text-xs font-medium text-tinta-2 group-open:inline">fechar</span>
      </summary>
      <div className="max-w-[70ch] space-y-2 px-4 pt-1 pb-4 leading-relaxed [&_li]:ml-4 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ul]:list-disc [&_ul]:space-y-1.5">
        {children}
      </div>
    </details>
  );
}
