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
  let dialog: HTMLDialogElement | undefined;
  consult.addEventListener('click', () => {
    play.settleForCapture();
    const plan = play.state;
    const lead = buildLotLead(data, plan, snapshot(stage));
    const template = document.querySelector<HTMLTemplateElement>('#lot-consultation')!;
    dialog = template.content.querySelector('dialog')!.cloneNode(true) as HTMLDialogElement;
    document.body.append(dialog);
    const card = dialog.querySelector<HTMLElement>('.cs-card')!;
    init(card);
    const label = data.address || (data.manual ? 'Typical lot' : 'Lot study');
    const description = plan.type === 'conversion' ? 'garage conversion' : 'detached ADU';
    const caption = label + ' · ' + plan.size + ' sq ft ' + description;
    dialog.querySelector('img')!.src = lead.snapshot;
    dialog.querySelector('figcaption')!.textContent = caption;
    dialog.querySelector('textarea')!.value = 'I’d like to discuss this plan for ' + label + ': a ' + plan.size + ' sq ft ' + description + '.';
    const attachment = document.createElement('input');
    attachment.type = 'hidden'; attachment.name = 'lot_plan'; attachment.value = JSON.stringify(lead);
    dialog.querySelector('form')!.append(attachment);
    dialog.querySelector('.lot-close')!.addEventListener('click', () => dialog?.close());
    dialog.addEventListener('close', () => { dialog?.remove(); dialog = undefined; consult.focus(); }, {once:true});
    dialog.showModal();
  });
  return () => { dialog?.remove(); host.replaceChildren(); };
}
