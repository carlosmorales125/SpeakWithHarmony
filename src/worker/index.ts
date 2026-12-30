import { net } from 'electron';
import type { Endpoint } from '@shared/rpc';
import { RpcPeer } from '@shared/rpc';
import { workerEvents, workerMethods, type Secrets } from '@shared/worker-protocol';
import { createTutor } from '../main/harness/service';
import { sherpaEngines } from './voice/engines';
import { testEngines } from './voice/test-engines';
import { VoiceService } from './voice/voice-service';

/** In memory only. */
const memory: { secrets: Secrets | null } = { secrets: null };

function serve(endpoint: Endpoint): void {
  const tutor = createTutor({
    secrets: () => memory.secrets,
    // Electron's fetch follows the system's proxy settings. Node's doesn't.
    fetch: (url, init) => net.fetch(url, init),
    onSaid: (said) => main.emit('tutor:said', said),
  });
  // Main never passes this on in an installed copy.
  const engines = process.env.HARMONY_TEST_VOICE ? testEngines : sherpaEngines;
  const voice = new VoiceService(engines, (event, payload) => main.emit(event, payload));
  const main = new RpcPeer(endpoint, {
    calls: {},
    serves: workerMethods,
    emits: workerEvents,
    hears: {},
    handlers: {
      ping: () => ({ pid: process.pid }),
      'secrets:set': (next) => {
        memory.secrets = next;
      },
      'tutor:ask': (input) => tutor.ask(input),
      'tutor:review': (input) => tutor.review(input),
      'tutor:stop': ({ askId }) => tutor.stop(askId),
      'voice:speak': (input) => voice.speak(input),
      'voice:listen': (input) => voice.listen(input),
      'voice:stopListening': () => voice.stopListening(),
      'voice:frames': (samples) => voice.frames(samples),
      'voice:unload': (part) => voice.unload(part),
      shutdown: () => {
        memory.secrets = null;
        // Leave time for the reply to be sent.
        setImmediate(() => process.exit(0));
      },
    },
  });
  main.emit('ready', {});
}

process.parentPort.once('message', ({ ports: [port] }) => {
  if (!port) throw new Error('The worker was started without a port');
  serve({
    postMessage: (message) => port.postMessage(message),
    onMessage: (listener) => {
      port.on('message', (event) => listener(event.data));
      port.start();
    },
  });
});
