# Plano — Patrimônio Amigos em Cristo

Cada etapa termina com algo **usável no aparelho**. Primeiro o app funcionando offline; o Google depois.

## Etapa 1 — Entrar e cadastrar (offline)
- Tela **Entrar**: logo, nome lembrado no aparelho, PIN de 4 dígitos. No primeiro uso, cria o administrador.
- **Equipamentos**: cadastro (com "quantos iguais?"), edição, baixa, exclusão com "Desfazer".
  Código automático `PREFIXO-NNN`.
- Lista com busca e filtros (categoria, local, estado); **Início** com totais.
- **Ajustes**: usuários (administrador cria/desativa e troca PIN), categorias (acrescentar), sair.
- Remove a entidade de exemplo "Itens" da base.

## Etapa 2 — Etiquetas em PDF
- Tela **Etiquetas**: escolher (não impressas / por categoria / uma a uma), pular as N primeiras.
- PDF A4 com 70 etiquetas de 4 × 2 cm (5 × 14), linhas de corte; logo + código + nome + QR code.
- Marca "etiqueta impressa"; calibração das margens em Ajustes.
- Depois de gerar: **Compartilhar** (menu do celular → WhatsApp, e-mail…) ou **Baixar/Abrir** para imprimir.

## Etapa 3 — Planilha do Google e login pelo servidor (modelo do Sistema CCA)
Regra (17/12/2026): **quem tem login entra só com nome + PIN — ninguém cola código de conexão.**
- Pasta "Patrimônio Amigos em Cristo" no Drive pessoal, com a planilha (abas EQUIPAMENTOS, CATEGORIAS,
  USUARIOS, SESSOES).
- O endereço do servidor (Apps Script) fica fixo no app. O **servidor confere o PIN** e devolve um código de
  sessão; esse código substitui o token na sincronização. O código `APP1:` deixa de existir para os usuários.
- Usuários e PINs ficam **só na planilha** (não vão para os celulares). Bloqueio: 5 PINs errados → 15 min.
- 1º login em cada celular precisa de internet; depois o app funciona offline até tocar em "Sair".
  Administrador desativar alguém encerra as sessões dessa pessoa.
- Primeiro acesso: enquanto não houver nenhum usuário na planilha, a tela "Primeiro acesso" cria o
  administrador no servidor (feito pelo Iristenio logo após a instalação).
- Aviso de códigos repetidos (regra 4). Os dados de teste dos celulares são descartados nessa troca.

## Etapa 4 — Publicação e lista pública (QR code)
- Organização no GitHub + endereço próprio; instalar nos 5 celulares.
- Página pública só leitura (`/lista`), lendo os dados da planilha; item da etiqueta em destaque.

## Fase 2 (depois)
- Foto do equipamento.
