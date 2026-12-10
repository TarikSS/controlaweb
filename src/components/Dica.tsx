/**
 * Faixa de ajuda "💡" que abre ao clicar. Use no topo de toda tela e em todo campo que exige configuração.
 * Sem JavaScript: funciona com <details>, inclusive no celular.
 */
export function Dica({ titulo, children, aberta = false }: { titulo: string; children: React.ReactNode; aberta?: boolean }) {
  return (
    <details open={aberta} className="group rounded-lg border border-amber-200 bg-amber-50/60 text-sm text-amber-950">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 select-none [&::-webkit-details-marker]:hidden">
        <span aria-hidden>💡</span>
        <span className="font-medium">{titulo}</span>
        <span className="ml-auto text-xs text-amber-700 group-open:hidden">ver como fazer</span>
        <span className="ml-auto hidden text-xs text-amber-700 group-open:inline">fechar</span>
      </summary>
      <div className="space-y-2 border-t border-amber-200 px-4 py-3 leading-relaxed [&_li]:ml-4 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ul]:list-disc [&_ul]:space-y-1">
        {children}
      </div>
    </details>
  );
}
