/** Capture our model in the same render tick and open the site's shared contact card. */
import { buildLotLead, studioUrl, SNAPSHOT_BYTES } from './lead';
import type { LotData } from './data';
import type { LotStage } from './scene/stage';
import type { initPlay } from './play';
import { init } from '../contact/contact-sheet.init';

function snapshot(stage: LotStage) {
  const canvas = stage.renderer.domElement;
  stage.renderer.render(stage.scene, stage.camera);
  const thumb = document.createElement('canvas');
  const ctx = thumb.getContext('2d')!;
  for (let size = 680; size >= 42; size = Math.floor(size * .78)) {
    thumb.width = Math.max(1, Math.round(size * canvas.width / Math.max(canvas.width, canvas.height)));
    thumb.height = Math.max(1, Math.round(size * canvas.height / Math.max(canvas.width, canvas.height)));
    ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
    const png = thumb.toDataURL('image/png');
    if ((png.length - 22) * .75 <= SNAPSHOT_BYTES) return png;
  }
  throw new Error('The plan preview could not be captured.');
}

export function connectLead(data: LotData, stage: LotStage, play: ReturnType<typeof initPlay>) {
  const host = document.getElementById('lot-lead')!;
  const consult = document.createElement('button'), link = document.createElement('a');
  consult.type = 'button'; consult.textContent = 'Get a free consultation';
  link.textContent = 'Design it in the Studio';
  const refresh = () => { link.href = studioUrl(play.state); };
  refresh();
  for (const event of ['click','focus','pointerdown','contextmenu']) link.addEventListener(event, refresh);
  consult.disabled = !play.state.ready;
  host.replaceChildren(consult, link);
  void play.whenPlaced.then(() => {
    if (host.contains(consult)) consult.disabled = !play.state.ready;
  });
  const canvas = stage.renderer.domElement;
  const unavailable = document.createElement('p'), withoutPlan = document.createElement('a');
  unavailable.setAttribute('role', 'status');
  withoutPlan.href = '/contact-us/#contact';
  withoutPlan.textContent = 'Request a consultation without a plan image';
  const lost = () => stage.renderer.getContext().isContextLost();
  function pauseCapture() {
    if (!host.contains(consult)) return;
    const focused = document.activeElement === consult;
    consult.replaceWith(unavailable, withoutPlan);
    unavailable.textContent = 'The 3D view was interrupted. Your plan will be available again when the view reconnects.';
    if (focused) withoutPlan.focus({preventScroll:true});
  }
  function resumeCapture() {
    requestAnimationFrame(() => {
      if (!host.contains(unavailable) || lost()) return;
      // Three has re-created its GPU resources. Draw this plan before advertising its picture.
      stage.renderer.render(stage.scene, stage.camera);
      if (lost()) return;
      const focused = document.activeElement === withoutPlan;
      unavailable.replaceWith(consult);
      withoutPlan.remove();
      consult.disabled = !play.state.ready;
      if (focused) consult.focus({preventScroll:true});
    });
  }
  canvas.addEventListener('webglcontextlost', pauseCapture);
  canvas.addEventListener('webglcontextrestored', resumeCapture);
  if (lost()) pauseCapture();
  let activeDialog: HTMLDialogElement | undefined;
  consult.addEventListener('click', () => {
    if (activeDialog?.open) return;
    if (lost()) { pauseCapture(); return; }
    // Native close events are queued. A fast reopen can precede the previous close handler.
    activeDialog?.remove();
    play.settleForCapture();
    const plan = play.state;
    const preview = snapshot(stage);
    if (lost()) { pauseCapture(); return; }
    const lead = buildLotLead(data, plan, preview);
    const trigger = document.activeElement;
    const returnFocus = trigger instanceof HTMLElement &&
      trigger.matches('.nav__cta, .menu__cta, .sticky-cta a, [data-menu-toggle]') ? trigger : consult;
    const template = document.querySelector<HTMLTemplateElement>('#lot-consultation')!;
    const dialog = template.content.querySelector('dialog')!.cloneNode(true) as HTMLDialogElement;
    activeDialog = dialog;
    document.body.append(dialog);
    const card = dialog.querySelector<HTMLElement>('.cs-card')!;
    init(card);
    const label = data.address || (data.manual ? 'Typical lot' : 'Lot study');
    const description = plan.type === 'conversion' ? 'garage conversion' : 'detached ADU';
    const caption = label + ' · ' + (plan.pose ? plan.size + ' sq ft ' + description : 'Parcel study · no detached ADU placed');
    dialog.querySelector('img')!.src = lead.snapshot;
    dialog.querySelector('figcaption')!.textContent = caption;
    dialog.querySelector('textarea')!.defaultValue = plan.pose
      ? 'I’d like to discuss this plan for ' + label + ': a ' + plan.size + ' sq ft ' + description + '.'
      : 'I’d like to discuss ADU options for ' + label + '. My lot study shows the existing buildings and no detached ADU placement.';
    const attachment = document.createElement('input');
    attachment.type = 'hidden'; attachment.name = 'lot_plan'; attachment.value = JSON.stringify(lead);
    dialog.querySelector('form')!.append(attachment);
    dialog.querySelector('.lot-close')!.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (activeDialog === dialog) {
        activeDialog = undefined;
        returnFocus.focus({preventScroll:true});
      }
    }, {once:true});
    dialog.showModal();
  });
  return () => {
    canvas.removeEventListener('webglcontextlost', pauseCapture);
    canvas.removeEventListener('webglcontextrestored', resumeCapture);
    activeDialog?.remove(); activeDialog = undefined; host.replaceChildren();
  };
}
