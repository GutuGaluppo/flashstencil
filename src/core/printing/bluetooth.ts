/**
 * Camada fina sobre Web Bluetooth para o spike da Fase 0. Só funciona no Chrome, em HTTPS ou
 * localhost, e o seletor de dispositivo só abre depois de um clique do usuário.
 */

/** Serviços comuns em impressoras BLE. O Chrome só deixa ler os serviços declarados aqui. */
export const KNOWN_SERVICES: BluetoothServiceUUID[] = [
  0xff00,
  0xff10,
  0xff12,
  0xff80,
  0xffe0,
  0xffe5,
  0xfff0,
  0xfee7,
  0xae30,
  0x18f0,
  0x180a,
  0x180f,
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
];

export interface CharInfo {
  service: string;
  uuid: string;
  properties: string[];
  characteristic: BluetoothRemoteGATTCharacteristic;
}

/**
 * Característica de escrita preferida: FF02, onde a linha Phomemo recebe os dados.
 * Se não existir, a primeira sem resposta, depois qualquer com escrita. Devolve -1 sem opção.
 */
export function pickDefaultWritable(chars: { uuid: string; properties: string[] }[]): number {
  const writes = (c: { properties: string[] }) => c.properties.some((p) => p.startsWith("write"));
  const ff02 = chars.findIndex((c) => /^0000ff02-/i.test(c.uuid) && writes(c));
  if (ff02 >= 0) return ff02;
  const noResp = chars.findIndex((c) => c.properties.includes("writeWithoutResponse"));
  if (noResp >= 0) return noResp;
  return chars.findIndex(writes);
}

/** Bytes de um DataView respeitando deslocamento e tamanho. */
export function dataViewBytes(view: DataView): Uint8Array {
  return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
}

export function isBluetoothAvailable(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator;
}

/** Converte "ff00" ou "0xff00" em número e deixa UUIDs completos como texto. */
export function parseServiceUuid(text: string): BluetoothServiceUUID {
  const t = text.trim().toLowerCase();
  if (/^(0x)?[0-9a-f]{4}$/.test(t)) return Number.parseInt(t.replace("0x", ""), 16);
  return t;
}

export async function requestPrinter(extraServices: string[]): Promise<BluetoothDevice> {
  const optionalServices = [
    ...KNOWN_SERVICES,
    ...extraServices.filter(Boolean).map(parseServiceUuid),
  ];
  return navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices });
}

export function propertiesOf(c: BluetoothRemoteGATTCharacteristic): string[] {
  const p = c.properties;
  const names: [boolean, string][] = [
    [p.read, "read"],
    [p.write, "write"],
    [p.writeWithoutResponse, "writeWithoutResponse"],
    [p.notify, "notify"],
    [p.indicate, "indicate"],
  ];
  return names.filter(([on]) => on).map(([, name]) => name);
}

export async function discover(device: BluetoothDevice): Promise<{
  server: BluetoothRemoteGATTServer;
  characteristics: CharInfo[];
}> {
  if (!device.gatt)
    throw new Error("Este dispositivo não expõe GATT. Pode ser só Bluetooth clássico.");
  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();
  const characteristics: CharInfo[] = [];
  for (const service of services) {
    const chars = await service.getCharacteristics();
    for (const characteristic of chars) {
      characteristics.push({
        service: service.uuid,
        uuid: characteristic.uuid,
        properties: propertiesOf(characteristic),
        characteristic,
      });
    }
  }
  return { server, characteristics };
}

export interface WriteOptions {
  chunkSize: number;
  delayMs: number;
  /** Força escrita com resposta, mais lenta e mais segura. */
  withResponse: boolean;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Escreve os blocos em ordem. Para entre blocos se o sinal for abortado. */
export async function writeChunks(
  characteristic: BluetoothRemoteGATTCharacteristic,
  chunks: Uint8Array<ArrayBuffer>[],
  options: WriteOptions,
  onProgress: (sent: number, total: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const canWithout = characteristic.properties.writeWithoutResponse;
  const canWith = characteristic.properties.write;
  if (!canWithout && !canWith) throw new Error("A característica escolhida não aceita escrita.");
  const useResponse = options.withResponse ? canWith : !canWithout;
  for (let i = 0; i < chunks.length; i++) {
    if (signal?.aborted) throw new DOMException("Impressão cancelada.", "AbortError");
    const chunk = chunks[i];
    if (!chunk) continue;
    if (useResponse) await characteristic.writeValueWithResponse(chunk);
    else await characteristic.writeValueWithoutResponse(chunk);
    onProgress(i + 1, chunks.length);
    if (options.delayMs > 0) await sleep(options.delayMs);
  }
}
