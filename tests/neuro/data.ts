// Node loaders for the real Neuro Lab data (client/public/neuro).
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeConnectome, type Graph } from '../../client/src/neuro/engine';
import { decodeNeurons, type NeuronMeta, type NeuronTable } from '../../client/src/neuro/neurons';
import type { MBData } from '../../client/src/neuro/types';

const DIR = 'client/public/neuro/';

export function loadConnectome(): Graph {
  const m = JSON.parse(readFileSync(`${DIR}connectome.json`, 'utf8')) as { parts: { file: string }[] };
  const raw = Buffer.concat(m.parts.map((p) => readFileSync(DIR + p.file)));
  return decodeConnectome(gunzipSync(raw));
}

export function loadNeurons(): NeuronTable {
  const meta = JSON.parse(readFileSync(`${DIR}neurons.json`, 'utf8')) as NeuronMeta;
  return decodeNeurons(gunzipSync(readFileSync(`${DIR}neurons.bin.gz`)), meta);
}

export function loadMB(): MBData {
  return JSON.parse(readFileSync(`${DIR}mb.json`, 'utf8')) as MBData;
}
