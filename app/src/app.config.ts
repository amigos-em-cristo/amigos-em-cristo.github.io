// ============================================================================
//  CONFIGURAÇÃO DO APP — o primeiro arquivo a ajustar num projeto novo.
//  (O script criar-projeto.ps1 preenche estes valores perguntando ao usuário.)
// ============================================================================

export type Dispositivo = 'tablet' | 'celular' | 'pc';

export const APP = {
  /** Nome completo (aparece na tela de instalação e no título). */
  nome: 'Patrimônio Amigos em Cristo',
  /** Nome curto (aparece embaixo do ícone na tela inicial). */
  nomeCurto: 'Patrimônio',
  descricao: 'Inventário dos equipamentos do Ministério Amigos em Cristo, com etiquetas e QR code',
  /** Cor principal (botões, destaques, barra do sistema). */
  corPrimaria: '#2b5a8e',
  /**
   * Em quais aparelhos o app será usado. Muda o layout:
   *  • só 'celular'           → layout de celular em qualquer tela, orientação retrato
   *  • inclui 'tablet'        → menu lateral em paisagem, alvos de toque grandes (48 px)
   *  • inclui 'pc'            → efeitos de mouse (hover) e atalhos de teclado
   *  • só 'pc'                → alvos de toque menores (40 px)
   */
  dispositivos: ['celular', 'tablet'] as Dispositivo[],
  /**
   * Endereço do app publicado (vai no QR code das etiquetas). Preenchido na publicação (Etapa 4).
   * Vazio = usa o endereço em que o app está aberto.
   */
  enderecoPublico: 'https://amigos-em-cristo.github.io/',
  /**
   * Endereço do servidor (Google Apps Script, termina em /exec). Fica fixo no app: ninguém cola código de
   * conexão — cada pessoa entra com nome + PIN. Preenchido na instalação do servidor (Etapa 3).
   */
  enderecoServidor: 'https://script.google.com/macros/s/AKfycbxlVrSa01qFNSZNLvUOzt5SKqsT0TuPow3LaeKlwBBZNqdMSol3NHcBwG6Irh3l2Mbv/exec',
};

export const usaDispositivo = (d: Dispositivo) => APP.dispositivos.includes(d);
export const somenteCelular = APP.dispositivos.length === 1 && APP.dispositivos[0] === 'celular';
export const somentePc = APP.dispositivos.length === 1 && APP.dispositivos[0] === 'pc';
