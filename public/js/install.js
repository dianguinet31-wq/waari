// Installation sur l'écran d'accueil.
import { sheet, toast, html } from './ui.js';

let deferred = null;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferred = event;
});

export async function install() {
  if (window.matchMedia('(display-mode: standalone)').matches) { toast('WAARI est déjà installée.'); return; }
  if (deferred) {
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    return;
  }
  sheet('Installer WAARI', html`
    <p><strong>Android (Chrome)</strong> : ouvrez le menu ⋮ puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p>
    <p><strong>iPhone (Safari)</strong> : touchez le bouton Partager puis « Sur l’écran d’accueil ».</p>`);
}
