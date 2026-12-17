import { render } from 'preact';
import { App } from './ui/App';
import { APP, somenteCelular, somentePc, usaDispositivo } from './app.config';
import { garantirDadosIniciais, lerConfig, pedirArmazenamentoPersistente } from './dados/repositorio';
import { aplicarTema } from './ui/tema';
import { depoisDeSincronizar, iniciarSincronizacao } from './sync/motor';
import { gravar, listarTodos, type Alteracao } from './dados/repositorio';
import { resolverCodigosRepetidos } from './dominio/equipamentos';
import './estilos/global.css';
import './estilos/formularios.css';
import './estilos/itens.css';
import './estilos/ajustes.css';
import './estilos/inventario.css';

// Perfil de dispositivos (app.config.ts) → classes que ajustam o layout (ver global.css)
const html = document.documentElement;
html.classList.toggle('so-celular', somenteCelular);
html.classList.toggle('so-pc', somentePc);
html.classList.toggle('com-pc', usaDispositivo('pc'));
html.style.setProperty('--primaria-app', APP.corPrimaria);
document.title = APP.nome;

lerConfig().then((c) => aplicarTema(c.tema));
// Regra 4: códigos repetidos (dois celulares sem internet) são renumerados depois de sincronizar
depoisDeSincronizar(async () => {
  const { renumerar } = resolverCodigosRepetidos(await listarTodos('equipamentos'));
  if (renumerar.length) await gravar(renumerar.map((registro) => ({ entidade: 'equipamentos', registro }) as Alteracao));
});
garantirDadosIniciais().then(() => iniciarSincronizacao());
pedirArmazenamentoPersistente();

render(<App />, document.getElementById('app')!);
