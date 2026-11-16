import { describe, expect, it } from "vitest";
import { dataViewBytes, parseServiceUuid, pickDefaultWritable } from "./bluetooth";

/** Características do M08F lidas no nRF Connect em 16 nov 2026, firmware 1.2.1. */
const M08F = [
  { uuid: "49535343-6daa-4d02-abf6-19569aca69fe", properties: ["write"] },
  { uuid: "49535343-8841-43f4-a8d4-ecbe34729bb3", properties: ["write", "writeWithoutResponse"] },
  { uuid: "49535343-1e4d-4bd9-ba61-23c647249616", properties: ["notify"] },
  { uuid: "0000ff11-0000-1000-8000-00805f9b34fb", properties: ["writeWithoutResponse", "notify"] },
  { uuid: "0000ff01-0000-1000-8000-00805f9b34fb", properties: ["notify"] },
  { uuid: "0000ff02-0000-1000-8000-00805f9b34fb", properties: ["write", "writeWithoutResponse"] },
];

describe("pickDefaultWritable", () => {
  it("prefere a FF02 do serviço FF00", () => {
    expect(pickDefaultWritable(M08F)).toBe(5);
  });

  it("sem FF02 usa a primeira com escrita sem resposta", () => {
    expect(pickDefaultWritable(M08F.slice(0, 5))).toBe(1);
  });

  it("sem escrita sem resposta usa qualquer escrita", () => {
    expect(pickDefaultWritable([M08F[2], M08F[0]].filter((c) => c !== undefined))).toBe(1);
  });

  it("devolve -1 quando nada aceita escrita", () => {
    expect(pickDefaultWritable([{ uuid: "x", properties: ["notify", "read"] }])).toBe(-1);
    expect(pickDefaultWritable([])).toBe(-1);
  });
});

describe("parseServiceUuid", () => {
  it("converte UUID curto em número", () => {
    expect(parseServiceUuid("ff00")).toBe(0xff00);
    expect(parseServiceUuid("0xFF10")).toBe(0xff10);
  });

  it("mantém UUID completo em minúsculas", () => {
    expect(parseServiceUuid(" E7810A71-73AE-499D-8C15-FAA9AEF0C3F2 ")).toBe(
      "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
    );
  });
});

describe("dataViewBytes", () => {
  it("respeita deslocamento e tamanho do DataView", () => {
    const buffer = new Uint8Array([9, 9, 1, 2, 3, 9]).buffer;
    const bytes = dataViewBytes(new DataView(buffer, 2, 3));
    expect(Array.from(bytes)).toEqual([1, 2, 3]);
  });
});
