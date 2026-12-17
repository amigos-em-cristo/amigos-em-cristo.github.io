// Navegação por "#/tela" — funciona offline e no GitHub Pages sem configuração extra.
//
// ► Nova tela: acrescente em TELAS e em MENU (e o componente em App.tsx).
import type { ComponentType, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { IconeCaixa, IconeConfig, IconeEtiqueta, IconeHoje } from './icones';

export const TELAS = ['inicio', 'equipamentos', 'etiquetas', 'config'] as const;
export type Tela = (typeof TELAS)[number];

/** Itens do menu (lateral em telas largas, rodapé no celular). "config" fica sempre por último. */
export const MENU: { tela: Tela; rotulo: string; Icone: ComponentType<JSX.SVGAttributes<SVGSVGElement>> }[] = [
  { tela: 'inicio', rotulo: 'Início', Icone: IconeHoje },
  { tela: 'equipamentos', rotulo: 'Equipamentos', Icone: IconeCaixa },
  { tela: 'etiquetas', rotulo: 'Etiquetas', Icone: IconeEtiqueta },
  { tela: 'config', rotulo: 'Ajustes', Icone: IconeConfig },
];

function lerTela(): Tela {
  const nome = location.hash.replace(/^#\/?/, '').split('?')[0] as Tela;
  return TELAS.includes(nome) ? nome : TELAS[0];
}

/** Vai para a tela; `parametros` vira "#/tela?chave=valor" (ex.: filtro de categoria). */
export function irPara(tela: Tela, parametros?: Record<string, string>) {
  const consulta = parametros ? '?' + new URLSearchParams(parametros).toString() : '';
  location.hash = `/${tela}${consulta}`;
}

/** Lê um parâmetro do endereço atual ("#/equipamentos?categoria=cat-som" → "cat-som"). */
export function parametroDaRota(chave: string): string | null {
  const consulta = location.hash.split('?')[1];
  return consulta ? new URLSearchParams(consulta).get(chave) : null;
}

export function useTela(): Tela {
  const [tela, setTela] = useState<Tela>(lerTela);
  useEffect(() => {
    const aoMudar = () => setTela(lerTela());
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);
  return tela;
}
