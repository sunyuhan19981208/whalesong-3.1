import {prepareAtelier} from './character-atelier.js';
import {createAvatar} from './avatar.js';
import {equipAvatar} from './weapon-models.js';

const models = {
  deepseek:'https://www.aplaybox.com/details/model/PUsoUrcaXfEo',
  claude:'https://www.aplaybox.com/details/model/Ij2AigrRGB6n',
  gemini:'https://www.aplaybox.com/details/model/ZqfaqjvVGpQC',
  gpt:'https://www.aplaybox.com/details/model/0BBILN0j0TSH'
};

export async function loadGameAvatar(id,signal) {
  if (!Object.hasOwn(models,id)) {
    await prepareAtelier();
    signal?.throwIfAborted();
    return equipAvatar(createAvatar(id),id,weaponFor(id));
  }
  const {loadExternalAvatar} = await import('./external-avatar.js');
  signal?.throwIfAborted();
  const url = new URL('../models/'+id+'.glb',import.meta.url);
  if (id === 'deepseek') url.searchParams.set('v','manny-c01');
  const avatar = await loadExternalAvatar({url:url.href,signal});
  avatar.source = models[id];
  avatar.author = 'Manny';
  return equipAvatar(avatar,id,weaponFor(id));
}
