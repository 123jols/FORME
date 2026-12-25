import { crc32 } from "node:zlib";

export interface ZipEntry { name: string; bytes: Uint8Array }
/** A plain, uncompressed ZIP, one file at a time. Images are compressed already. Up to 4 GB. */
export async function* zip(entries: AsyncIterable<ZipEntry>): AsyncGenerator<Uint8Array> {
  const directory: Buffer[] = [];
  let offset = 0;
  for await (const { name, bytes } of entries) {
    const path = Buffer.from(name, "utf8"), crc = crc32(bytes), common = Buffer.alloc(26);
    // version 2.0, UTF-8 names, stored, 1 Jan 2026
    common.writeUInt16LE(20, 0); common.writeUInt16LE(0x0800, 2); common.writeUInt16LE(0, 4); common.writeUInt16LE(0, 6); common.writeUInt16LE(((2026 - 1980) << 9) | (1 << 5) | 1, 8);
    common.writeUInt32LE(crc, 10); common.writeUInt32LE(bytes.byteLength, 14); common.writeUInt32LE(bytes.byteLength, 18); common.writeUInt16LE(path.length, 22);
    const head = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), common, path]);
    directory.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00", "latin1"), common, centralTail(offset), path]));
    yield head; yield bytes;
    offset += head.length + bytes.byteLength;
  }
  const all = Buffer.concat(directory), end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1"); end.writeUInt16LE(directory.length, 8); end.writeUInt16LE(directory.length, 10); end.writeUInt32LE(all.length, 12); end.writeUInt32LE(offset, 16);
  yield all; yield end;
}
/** Comment length, disk, attributes, then where the file starts. */
function centralTail(offset: number): Buffer {
  const b = Buffer.alloc(14);
  b.writeUInt32LE(offset, 10);
  return b;
}
