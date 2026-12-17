# Especificação — Patrimônio Amigos em Cristo

**Para quem:** Ministério Amigos em Cristo — Capela Sagrado Coração de Jesus
(Paróquia Nossa Senhora de Lourdes, Antonio Diogo, Redenção/CE).

**Para que serve:** manter o registro simples dos equipamentos do ministério (cabos, microfones, caixas de
som, mobiliário…) e imprimir **etiquetas adesivas de 4 cm × 2 cm** com código e QR code para colar neles.

**Aparelhos:** celular (principal) e tablet. **Cor:** azul da logo `#2b5a8e` (vermelho da logo `#9e3135` nos
destaques). **Dados:** planilha do Google numa pasta própria no Drive pessoal do Iristenio
("Patrimônio Amigos em Cristo"), com backup e uso em vários aparelhos. Funciona sem internet.

---

## 1. Entidades

### Equipamento
| Campo | Obrigatório | Observação |
|---|---|---|
| `codigo` | sim (automático) | Ex.: `SOM-007`. Gerado pelo app, não muda depois de impresso (regra 3). |
| `nome` | sim | Ex.: "Cabo XLR 10 m", "Caixa ativa JBL", "Cadeira de plástico branca". |
| `categoria` | sim | Uma das categorias (abaixo). Define o prefixo do código. |
| `marca_modelo` | não | Ex.: "Shure SM58". |
| `numero_serie` | não | |
| `local` | não | Onde fica guardado/instalado. Ex.: "Altar", "Sacristia", "Armário do som". Lista sugere os já usados. |
| `estado` | sim | Bom · Regular · Ruim · Sem funcionar. Padrão: Bom. |
| `origem` | não | Compra · Doação · Empréstimo. |
| `data_aquisicao` | não | Data (dd/mm/aaaa). |
| `valor` | não | Valor do bem em reais. **Só aparece para quem entrou com nome + PIN** — nunca na lista pública do QR code. O Início mostra a soma. |
| `observacoes` | não | Texto livre. |
| `etiqueta_impressa` | — | Marcado automaticamente ao gerar o PDF (pode desmarcar para reimprimir). |
| `cadastrado_por` | — | Nome do usuário logado. |
| `status` | — | `ativo` · `baixado` (saiu do patrimônio: quebrou, doado, perdido) · `excluido` (lógico). |
| `motivo_baixa` | — | Preenchido ao dar baixa. |

### Categoria (8 iniciais; o administrador pode acrescentar outras)
| Prefixo | Categoria |
|---|---|
| `SOM` | Som (caixas, mesa, amplificador) |
| `MIC` | Microfones e acessórios |
| `CAB` | Cabos e extensões |
| `INS` | Instrumentos musicais |
| `ILU` | Iluminação e elétrica |
| `MOB` | Mobiliário |
| `LIT` | Liturgia e decoração |
| `OUT` | Outros |

### Usuário
| Campo | Observação |
|---|---|
| `nome` | Ex.: "Iristenio". Único. |
| `pin` | 4 dígitos. Guardado na planilha de forma embaralhada (não em texto puro). |
| `administrador` | Sim/não. Só administrador cadastra usuários. |
| `ativo` | Sim/não. |

---

## 2. Regras de negócio

1. **Código automático**: `PREFIXO-NNN`, numeração própria por categoria, começando em 001
   (o próximo é o maior número já usado na categoria + 1, contando também os baixados e excluídos — um
   código nunca é reaproveitado).
2. **Cadastro em lote**: "Quantos iguais?" (1–50). Ex.: 10 cabos XLR iguais viram `CAB-001` … `CAB-010`,
   cada um com sua etiqueta.
3. **Código fixo**: depois que a etiqueta foi impressa, mudar a categoria **não** muda o código (avisar).
4. **Códigos repetidos**: se dois aparelhos cadastrarem sem internet ao mesmo tempo, podem gerar o mesmo
   código. Após sincronizar, o app mostra um aviso e renumera o que **ainda não teve etiqueta impressa**;
   se ambas já foram impressas, pede para resolver manualmente.
5. **Nada se apaga sem volta**: excluir é lógico, com "Desfazer". Equipamento que saiu do patrimônio leva
   **baixa** (continua no histórico, some da lista principal).
6. **Login simples, direto**: cada pessoa entra só com **nome + PIN** (cadastrados pelo administrador), em
   qualquer celular, **sem código de conexão com a planilha** (modelo do Sistema CCA). O servidor confere o
   PIN; 5 erros bloqueiam a conta por 15 min. O aparelho lembra o último nome; o login vale até "Sair".
7. **Primeiro acesso**: o primeiro usuário (Iristenio) é criado como administrador no primeiro uso.
8. **Etiqueta 4 × 2 cm**: logo pequena do ministério + código em letras grandes + nome curto do
   equipamento + QR code. Folha A4, com margens e espaçamento ajustáveis para casar com o papel adesivo.
9. **Escolher o que imprimir**: "Só as que ainda não foram impressas" (padrão), "Por categoria" ou
   "Escolher uma a uma". Opção de **pular as primeiras N etiquetas** (para reaproveitar folha já usada).
10. **QR code**: leva à **página pública do inventário** (só leitura), já destacando o equipamento daquela
    etiqueta. Ex.: `https://<endereço-do-app>/lista?c=CAB-003`.
11. **Enviar o PDF**: depois de gerar, botão **Compartilhar** (abre o menu do próprio celular para enviar
    por WhatsApp, e-mail, Drive…) e botão **Baixar** (para abrir e imprimir).
---

## 3. Telas

1. **Entrar** — logo do ministério, nome lembrado (com "Não é você?"), teclado de PIN grande.
2. **Início** — totais por categoria, quantos sem etiqueta, atalho "Imprimir etiquetas".
3. **Equipamentos** — lista com busca (nome/código/local), filtros por categoria, local e estado.
   Toque abre o formulário no painel. Botão "+" cadastra.
4. **Etiquetas** — escolher equipamentos → prévia da folha → "Gerar PDF" (abre para imprimir/compartilhar).
5. **Ajustes** — sincronização com a planilha, usuários (administrador), categorias, calibração da
   etiqueta (margens), tema, sair.
6. **Lista pública (QR code)** — página leve, sem login, só leitura: logo, nome da capela, lista dos
   equipamentos ativos (código, nome, categoria, local, estado) com busca; o item da etiqueta aparece em
   destaque no topo.

---

## 4. Decisões (respostas de 17/12/2026)

1. **Lista pública sem login**: qualquer pessoa que ler o QR code vê a lista (só leitura).
2. **Papel**: folha A4 adesiva **inteira**, com margem mínima de 4 mm em cada lado. O PDF traz uma grade de
   **5 colunas × 14 linhas = 70 etiquetas** de 4 × 2 cm (área de 20 × 28 cm, centralizada: 5 mm nas laterais,
   8,5 mm em cima e embaixo), com **linhas de corte** finas. Ajuste fino das margens em Ajustes, se a
   impressora deslocar.
3. **Foto**: fica para uma segunda fase.
4. **Categorias**: as 8 iniciais servem; o administrador pode **acrescentar outras** (nome + prefixo de
   3 letras, único). Categorias com equipamentos não são apagadas, só desativadas.
5. **Usuários**: Iristenio é o administrador; mais **4 pessoas** usam o app (usuários comuns).
6. **Só uma igreja**: o campo "local" é apenas o lugar dentro da capela.

## 5. Boas práticas de desenvolvimento (regra do projeto, 17/12/2026)

O código segue as práticas recomendadas atuais de desenvolvimento e de segurança da informação:

1. **Variáveis com `const` e `let`, nunca `var`** — `const` por padrão; `let` só quando o valor muda
   (ex.: contadores). Vale para o app (TypeScript) e para o servidor (Apps Script, motor V8). Conferido com o
   ESLint (regras `no-var` e `prefer-const`).
2. **Regras de negócio como funções puras, com testes automáticos** (`app/src/dominio`, `backend/*_nucleo.js`);
   o mesmo código do servidor é testado no computador antes de ir para o Google.
3. **Nada de segredo no código nem no aparelho**: PINs só no servidor, embaralhados (SHA-256 com sal, 1000
   voltas); o código de sessão também é guardado embaralhado na planilha.
4. **O servidor confere tudo de novo** (permissões, validações): a tela ajuda, mas não é a proteção.
5. **Dados enviados pelos usuários nunca viram fórmula na planilha** (proteção contra textos que começam
   com `=`, `+`, `-`, `@`).
6. **Mensagens de erro não revelam detalhes** (ex.: "Nome ou PIN incorreto", sem dizer qual dos dois).

