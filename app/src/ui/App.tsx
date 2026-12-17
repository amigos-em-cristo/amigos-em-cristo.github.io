import type { JSX } from 'preact';
import { useTela, type Tela } from './rotas';
import { MenuLateral } from './layout/MenuLateral';
import { PainelLateral } from './layout/PainelLateral';
import { BotaoNovo, type OpcaoNovo } from './layout/BotaoNovo';
import { AvisoAtualizacao } from './layout/AvisoAtualizacao';
import { AvisoDesfazer } from './componentes/AvisoDesfazer';
import { Dialogo } from './componentes/Dialogo';
import { ProvedorEstado, useEstado, type Painel } from './estado';
import { ProvedorSessao, useSessao } from './sessao';
import { TelaInicio } from './telas/TelaInicio';
import { TelaEquipamentos } from './telas/TelaEquipamentos';
import { TelaAjustes } from './telas/TelaAjustes';
import { TelaEtiquetas } from './telas/TelaEtiquetas';
import { TelaEntrar } from './telas/TelaEntrar';
import { FormEquipamento } from './paineis/FormEquipamento';
import { FormCategoria, FormMeuPin, FormUsuario } from './paineis/FormCadastros';
import { IconeCaixa } from './icones';
import { parametroDaRota } from './rotas';

/** ► Nova tela: acrescente aqui (e em TELAS/MENU, em rotas.ts). */
const TELA: Record<Tela, () => JSX.Element> = {
  inicio: TelaInicio,
  equipamentos: TelaEquipamentos,
  etiquetas: TelaEtiquetas,
  config: TelaAjustes,
};

/** ► Novo painel: título e conteúdo de cada tipo declarado em estado.tsx. */
function tituloPainel(p: Painel): string {
  switch (p.tipo) {
    case 'equipamento':
      return p.id ? 'Equipamento' : 'Novo equipamento';
    case 'usuario':
      return p.id ? 'Pessoa' : 'Nova pessoa';
    case 'meu-pin':
      return 'Trocar meu PIN';
    case 'categoria':
      return p.id ? 'Categoria' : 'Nova categoria';
  }
}

function ConteudoPainel({ painel }: { painel: Painel }) {
  switch (painel.tipo) {
    case 'equipamento':
      return <FormEquipamento id={painel.id} categoriaId={painel.categoriaId} />;
    case 'usuario':
      return <FormUsuario id={painel.id} />;
    case 'meu-pin':
      return <FormMeuPin />;
    case 'categoria':
      return <FormCategoria id={painel.id} />;
  }
}

function Estrutura() {
  const tela = useTela();
  const { painel, abrirPainel, fecharPainel } = useEstado();
  const Conteudo = TELA[tela];

  /** ► Opções do botão "+" (com uma só, ele cria direto). Na lista filtrada, já vem com a categoria. */
  const opcoesNovo: OpcaoNovo[] = [
    {
      rotulo: 'Equipamento',
      Icone: IconeCaixa,
      acao: () => abrirPainel({ tipo: 'equipamento', categoriaId: (tela === 'equipamentos' && parametroDaRota('categoria')) || undefined }),
    },
  ];

  return (
    <div class="estrutura">
      <MenuLateral atual={tela} />
      <main class="principal">
        <Conteudo />
        {tela !== 'config' && tela !== 'etiquetas' && <BotaoNovo opcoes={opcoesNovo} />}
      </main>
      {painel && (
        <PainelLateral titulo={tituloPainel(painel)} aoFechar={fecharPainel}>
          <ConteudoPainel painel={painel} />
        </PainelLateral>
      )}
    </div>
  );
}

/** Só mostra o app depois que alguém entrou (nome + PIN). */
function Portao() {
  const { usuario } = useSessao();
  if (usuario === undefined) return null;
  return usuario ? <Estrutura /> : <TelaEntrar />;
}

export function App() {
  return (
    <ProvedorEstado>
      <ProvedorSessao>
        <Portao />
      </ProvedorSessao>
      {/* Fora da Estrutura: continuam funcionando na tela Entrar */}
      <AvisoDesfazer />
      <AvisoAtualizacao />
      <Dialogo />
    </ProvedorEstado>
  );
}
