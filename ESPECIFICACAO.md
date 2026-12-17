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
| `observacoes` | não | Texto livre. |
| `etiqueta_impressa` | — | Marcado automaticamente ao gerar o PDF (pode desmarcar para reimprimir). |
| `cadastrado_por` | — | Nome do usuário logado. |
| `status` | — | `ativo` · `baixado` (saiu do patrimônio: quebrou, doado, perdido) · `excluido` (lógico). |
| `motivo_baixa` | — | Preenchido ao dar baixa. |

### Categoria (lista fixa no início, editável depois)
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
6. **Login simples**: o aparelho lembra o último nome usado; basta digitar o PIN de 4 dígitos. O login
   continua valendo no aparelho até tocar em "Sair" (não pede PIN toda vez que abre).
7. **Primeiro acesso**: o primeiro usuário (Iristenio) é criado como administrador no primeiro uso.
8. **Etiqueta 4 × 2 cm**: logo pequena do ministério + código em letras grandes + nome curto do
   equipamento + QR code. Folha A4, com margens e espaçamento ajustáveis para casar com o papel adesivo.
9. **Escolher o que imprimir**: "Só as que ainda não foram impressas" (padrão), "Por categoria" ou
   "Escolher uma a uma". Opção de **pular as primeiras N etiquetas** (para reaproveitar folha já usada).
10. **QR code**: leva à **página pública do inventário** (só leitura), já destacando o equipamento daquela
    etiqueta. Ex.: `https://<endereço-do-app>/lista?c=CAB-003`.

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

## 4. Perguntas em aberto

1. **Lista pública**: qualquer pessoa que ler o QR code verá a lista inteira (sem login). Pode ser assim,
   ou a lista deve pedir o PIN?
2. **Papel adesivo**: vocês já têm o papel? Qual marca/modelo (ex.: Pimaco, Colacril) e quantas etiquetas
   por folha? Se não tiver de 4 × 2 cm pronto, imprimimos em folha A4 adesiva inteira e recortamos
   (o PDF terá linhas de corte).
3. **Foto do equipamento**: querem tirar foto pelo celular? (Ajuda a identificar, mas ocupa espaço no
   Drive e deixa a sincronização mais lenta.) Sugestão: deixar para uma segunda fase.
4. **Categorias**: a lista acima serve? Falta alguma?
5. **Quem mais vai usar**: quantas pessoas (aproximadamente) e quem serão os administradores?
6. **Outros locais**: o ministério pode ter equipamentos em outra igreja no futuro? (Se sim, o "local"
   ganha também a igreja.)
