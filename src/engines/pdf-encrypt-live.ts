import { md5 } from '@pdfsmaller/pdf-encrypt-lite';
import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFWriter,
  PDFStreamWriter,
  PDFString,
  PDFParser,
  PDFXRefStreamParser,
  type PDFContext,
  type PDFObject,
} from 'pdf-lib';

const PADDING = new Uint8Array([40, 191, 78, 94, 78, 117, 138, 65, 100, 0, 78, 86, 255, 250, 1, 8, 46, 46, 0, 182, 208, 104, 62, 128, 47, 12, 169, 254, 100, 83, 105, 122]);
const ZERO16 = new Uint8Array(16);
const EMPTY = new Uint8Array(0);
export interface LiveEncryptPermissions {
  allowPrinting?: boolean;
  allowHighQualityPrint?: boolean;
  allowModifying?: boolean;
  allowCopying?: boolean;
  allowAnnotating?: boolean;
  allowFillingForms?: boolean;
  allowExtraction?: boolean;
  allowAssembly?: boolean;
}
export interface LiveEncryptOptions {
  algorithm?: 'aes256' | 'aes128';
  userPassword: string;
  ownerPassword: string;
  permissions: LiveEncryptPermissions;
}

const rand = (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const buf = (a: Uint8Array) => new Uint8Array(a);
const concat = (...arrays: Array<Uint8Array | number[]>) => {
  const out = new Uint8Array(arrays.reduce((s, a) => s + a.length, 0));
  let o = 0;
  for (const a of arrays) { out.set(a as ArrayLike<number>, o); o += a.length; }
  return out;
};
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const md5Bytes = (data: Uint8Array) => new Uint8Array(md5(buf(data)));
const u32 = (n: number) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
const sha = async (bits: number, data: Uint8Array) => new Uint8Array(await globalThis.crypto.subtle.digest(`SHA-${bits}`, buf(data)));
const importAes = (key: Uint8Array) => globalThis.crypto.subtle.importKey('raw', buf(key), 'AES-CBC', false, ['encrypt', 'decrypt']);
async function aesEncrypt(key: CryptoKey, iv: Uint8Array, data: Uint8Array, pad = true): Promise<Uint8Array> {
  const out = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: 'AES-CBC', iv: buf(iv) }, key, buf(data)));
  return pad ? out : out.subarray(0, data.length);
}
async function aesDecrypt(key: CryptoKey, iv: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  if (data.length && data.length % 16 === 0) {
    try {
      return new Uint8Array(await globalThis.crypto.subtle.decrypt({ name: 'AES-CBC', iv: buf(iv) }, key, buf(data)));
    } catch {}
  }
  const head = data.subarray(0, data.length - (data.length % 16));
  if (!head.length) return EMPTY;
  const lastIv = head.subarray(head.length - 16);
  const extra = await aesEncrypt(key, lastIv, new Uint8Array(16).fill(16), false);
  const out = new Uint8Array(await globalThis.crypto.subtle.decrypt({ name: 'AES-CBC', iv: buf(iv) }, key, buf(concat(head, extra))));
  const pad = out[out.length - 1];
  return pad >= 1 && pad <= 16 && pad <= out.length ? out.subarray(0, out.length - pad) : out;
}
function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const s = new Uint8Array(256);
  for (let i = 0; i < 256; i++) s[i] = i;
  for (let i = 0, r = 0; i < 256; i++) {
    r = (r + s[i] + key[i % key.length]) & 255;
    [s[i], s[r]] = [s[r], s[i]];
  }
  const out = new Uint8Array(data.length);
  for (let i = 0, n = 0, j = 0; i < data.length; i++) {
    j = (j + s[(n = (n + 1) & 255)]) & 255;
    [s[n], s[j]] = [s[j], s[n]];
    out[i] = data[i] ^ s[(s[n] + s[j]) & 255];
  }
  return out;
}
const readString = (v: PDFHexString | PDFString): Uint8Array =>
  v instanceof PDFHexString
    ? (() => {
        const t = v.asString().replace(/[^0-9a-f]/gi, '');
        const a = t.length % 2 ? `${t}0` : t;
        const r = new Uint8Array(a.length / 2);
        for (let i = 0; i < r.length; i++) r[i] = parseInt(a.slice(2 * i, 2 * i + 2), 16);
        return r;
      })()
    : v.asBytes();
const pad32 = (data: Uint8Array) => concat(data, PADDING.subarray(0, 32 - Math.min(32, data.length)));
const userPasswordBytes = (s: string) => new TextEncoder().encode(s.normalize('NFKC')).subarray(0, 127);
const legacyPassword = (s: string) =>
  [...s].every((c) => c.charCodeAt(0) < 256)
    ? Uint8Array.from([...s], (c) => c.charCodeAt(0))
    : new TextEncoder().encode(s);

async function hash6(revision: number, password: Uint8Array, uValidation: Uint8Array, uKey: Uint8Array): Promise<Uint8Array> {
  let hash = await sha(256, concat(password, uValidation, uKey));
  if (revision === 5) return hash;
  let last: Uint8Array = EMPTY;
  for (let i = 0; i < 64 || last[last.length - 1] > i - 32; i++) {
    const k = concat(password, hash, uKey);
    const block = new Uint8Array(64 * k.length);
    for (let j = 0; j < 64; j++) block.set(k, j * k.length);
    const aesKey = await importAes(hash.subarray(0, 16));
    last = await aesEncrypt(aesKey, hash.subarray(16, 32), block, false);
    let acc = 0;
    for (let j = 0; j < 16; j++) acc += last[j];
    hash = await sha([256, 384, 512][acc % 3], last);
  }
  return hash.subarray(0, 32);
}

class LiveCipher {
  constructor(
    public params: { stmMethod: string; strMethod: string; encryptMetadata: boolean },
    private fileKey: Uint8Array,
  ) {}
  private keys = new Map<string, Promise<CryptoKey>>();
  private method(kind: 'stream' | 'string') {
    return kind === 'stream' ? this.params.stmMethod : this.params.strMethod;
  }
  private objectKey(objNum: number, genNum: number, method: string): Uint8Array {
    if (method === 'AESV3') return this.fileKey;
    return md5Bytes(
      concat(
        this.fileKey,
        u32(objNum).subarray(0, 3),
        new Uint8Array([genNum & 255, (genNum >>> 8) & 255]),
        method === 'AESV2' ? [115, 65, 108, 84] : EMPTY,
      ),
    ).subarray(0, Math.min(this.fileKey.length + 5, 16));
  }
  private cryptoKey(key: Uint8Array): Promise<CryptoKey> {
    const id = hex(key);
    let value = this.keys.get(id);
    if (!value) {
      if (this.keys.size > 256) this.keys.clear();
      this.keys.set(id, (value = importAes(key)));
    }
    return value;
  }
  async decrypt(data: Uint8Array, objNum: number, genNum: number, kind: 'stream' | 'string'): Promise<Uint8Array> {
    const method = this.method(kind);
    if (method === 'None' || !data.length) return data;
    const key = this.objectKey(objNum, genNum, method);
    if (method === 'RC4') return rc4(key, data);
    if (data.length < 16) return EMPTY;
    return aesDecrypt(await this.cryptoKey(key), data.subarray(0, 16), data.subarray(16));
  }
  async encrypt(data: Uint8Array, objNum: number, genNum: number, kind: 'stream' | 'string'): Promise<Uint8Array> {
    const method = this.method(kind);
    if (method === 'None') return data;
    const key = this.objectKey(objNum, genNum, method);
    if (method === 'RC4') return rc4(key, data);
    const iv = rand(16);
    return concat(iv, await aesEncrypt(await this.cryptoKey(key), iv, data));
  }
}

async function transformObject(
  obj: PDFObject,
  transform: (data: Uint8Array, kind: 'stream' | 'string') => Promise<Uint8Array>,
  seen: WeakSet<object>,
): Promise<PDFObject> {
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    return PDFHexString.of(hex(await transform(readString(obj), 'string')));
  }
  if ((obj instanceof PDFDict || obj instanceof PDFArray) && seen.has(obj)) return obj;
  if (obj instanceof PDFDict) {
    seen.add(obj);
    const type = obj.get(PDFName.of('Type'));
    const signature =
      type === PDFName.of('Sig') ||
      type === PDFName.of('DocTimeStamp') ||
      (obj.has(PDFName.of('ByteRange')) && obj.has(PDFName.of('Contents')));
    for (const [key, value] of obj.entries()) {
      if (signature && key === PDFName.of('Contents')) continue;
      obj.set(key, await transformObject(value, transform, seen));
    }
  } else if (obj instanceof PDFArray) {
    seen.add(obj);
    for (let i = 0; i < obj.size(); i++) obj.set(i, await transformObject(obj.get(i), transform, seen));
  }
  return obj;
}

const skipStream = (dict: PDFDict, cipher: LiveCipher | null) => {
  const type = dict.get(PDFName.of('Type'));
  if (type === PDFName.of('XRef')) return true;
  if (type === PDFName.of('Metadata') && cipher && !cipher.params.encryptMetadata) return true;
  const filter = dict.get(PDFName.of('Filter'));
  return filter === PDFName.of('Crypt') || (filter instanceof PDFArray && filter.asArray().includes(PDFName.of('Crypt')));
};

export interface PdfSecurityInfo {
  encrypted: boolean;
  algorithm?: string;
  needsPassword: boolean;
  unsupported?: string;
  permissions?: LiveEncryptPermissions;
}

export async function inspectPdfSecurity(pdfBytes: Uint8Array): Promise<PdfSecurityInfo> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const ref = doc.context.trailerInfo.Encrypt;
  if (!ref) return { encrypted: false, needsPassword: false };
  const dict = (ref instanceof PDFRef ? doc.context.lookup(ref) : ref) as unknown;
  if (!(dict instanceof PDFDict)) return { encrypted: false, needsPassword: false };
  const val = (key: string) => dict.get(PDFName.of(key));
  const num = (key: string) => (val(key) instanceof PDFNumber ? (val(key) as PDFNumber).asNumber() : 0);
  const strBytes = (key: string): Uint8Array => {
    const v = val(key);
    return v instanceof PDFHexString || v instanceof PDFString ? readString(v) : EMPTY;
  };
  const filter = val('Filter')?.toString().replace(/^\//, '') ?? '';
  if (filter !== 'Standard') {
    return {
      encrypted: true,
      needsPassword: true,
      unsupported: `This PDF uses ${filter ? `“${filter}”` : 'an unknown'} security handler (certificate or DRM based), which can’t be opened with a password.`,
    };
  }
  const V = num('V');
  const R = num('R');
  const length = num('Length');
  let stm = 'RC4';
  if (V >= 4) {
    const cf = val('CF');
    const cfName = val('StmF')?.toString().replace(/^\//, '');
    const std = cf instanceof PDFDict && cfName ? cf.lookup(PDFName.of(cfName)) : undefined;
    const cfm = std instanceof PDFDict ? std.get(PDFName.of('CFM'))?.toString().replace(/^\//, '') : '';
    stm = cfm === 'AESV3' ? 'AESV3' : cfm === 'AESV2' ? 'AESV2' : cfm === 'V2' ? 'RC4' : 'None';
  }
  const keyLen = V >= 5 ? 32 : R === 2 ? 5 : Math.max(5, Math.min(16, Math.floor((length || 40) / 8)));
  const algorithm = stm === 'AESV3' ? 'AES-256' : stm === 'AESV2' ? 'AES-128' : `RC4 ${8 * keyLen}-bit`;
  const P = num('P');
  const permissions: LiveEncryptPermissions = {
    allowPrinting: Boolean(P & (1 << 2)),
    allowModifying: Boolean(P & (1 << 3)),
    allowCopying: Boolean(P & (1 << 4)),
    allowAnnotating: Boolean(P & (1 << 5)),
    allowFillingForms: Boolean(P & (1 << 8)),
    allowExtraction: Boolean(P & (1 << 9)),
    allowAssembly: Boolean(P & (1 << 10)),
    allowHighQualityPrint: Boolean(P & (1 << 11)),
  };
  let needsPassword = true;
  if (R === 6) {
    const U = strBytes('U');
    if (U.length >= 48) {
      const h = await hash6(6, userPasswordBytes(''), U.subarray(32, 40), EMPTY);
      needsPassword = !h.every((b, i) => b === U[i]);
    }
  } else if (V >= 4 && R === 4) {
    const U = strBytes('U');
    if (U.length >= 16) {
      let h = md5Bytes(concat(PADDING, strBytes('ID')));
      for (let i = 1; i <= 19; i++) h = md5Bytes(h.subarray(0, keyLen));
      const decrypt = (data: Uint8Array) => rc4(h.subarray(0, keyLen), data);
      needsPassword = !decrypt(U.subarray(0, 16)).every((b, i) => b === PADDING[i]);
    }
  } else if (R >= 2) {
    const U = strBytes('U');
    needsPassword = !U.every((b, i) => b === rc4(md5Bytes(concat(PADDING, strBytes('ID'))), PADDING)[i]);
  }
  return { encrypted: true, algorithm, needsPassword, permissions };
}

export async function encryptPdfLive(pdfBytes: Uint8Array, opts: LiveEncryptOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  if (doc.isEncrypted) throw new Error('This PDF is already encrypted. Unlock it first.');
  const permissions =
    0xfffff0c0 |
    ((opts.permissions.allowPrinting ?? true) ? 1 << 2 : 0) |
    ((opts.permissions.allowModifying ?? true) ? 1 << 3 : 0) |
    ((opts.permissions.allowCopying ?? true) ? 1 << 4 : 0) |
    ((opts.permissions.allowAnnotating ?? true) ? 1 << 5 : 0) |
    ((opts.permissions.allowFillingForms ?? true) ? 1 << 8 : 0) |
    ((opts.permissions.allowExtraction ?? true) ? 1 << 9 : 0) |
    ((opts.permissions.allowAssembly ?? true) ? 1 << 10 : 0) |
    ((opts.permissions.allowHighQualityPrint ?? true) ? 1 << 11 : 0);

  await doc.flush();
  const context = doc.context;
  let id0 = (() => {
    const id = context.trailerInfo.ID;
    const arr = id instanceof PDFRef ? context.lookup(id) : id;
    return arr instanceof PDFArray && arr.size() > 0 ? readString(arr.get(0) as PDFHexString | PDFString) : EMPTY;
  })();
  if (!id0.length) {
    id0 = rand(16);
    const h = PDFHexString.of(hex(id0));
    context.trailerInfo.ID = context.obj([h, h]);
  }

  let dict: PDFDict;
  let cipher: LiveCipher;
  const asHex = (b: Uint8Array) => PDFHexString.of(hex(b));

  if ((opts.algorithm ?? 'aes256') === 'aes256') {
    const fileKey = rand(32);
    const uPw = userPasswordBytes(opts.userPassword);
    const oPw = userPasswordBytes(opts.ownerPassword);
    const [uVal, uKey, oVal, oKey] = [rand(8), rand(8), rand(8), rand(8)];
    const U = concat(await hash6(6, uPw, uVal, EMPTY), uVal, uKey);
    const UE = await aesEncrypt(await importAes(await hash6(6, uPw, uKey, EMPTY)), ZERO16, fileKey, false);
    const O = concat(await hash6(6, oPw, oVal, U), oVal, oKey);
    const OE = await aesEncrypt(await importAes(await hash6(6, oPw, oKey, U)), ZERO16, fileKey, false);
    const perms = await aesEncrypt(await importAes(fileKey), ZERO16, concat(u32(permissions), new Uint8Array([255, 255, 255, 255]), [84, 97, 100, 98], rand(4)), false);
    const params = { V: 5, R: 6, keyLength: 32, O, U, OE, UE, P: permissions, encryptMetadata: true, stmMethod: 'AESV3', strMethod: 'AESV3', id0 };
    dict = context.obj({
      Filter: 'Standard', V: 5, R: 6, Length: 256, P: permissions,
      O: asHex(O), U: asHex(U), OE: asHex(OE), UE: asHex(UE), Perms: asHex(perms),
      EncryptMetadata: true,
      CF: { StdCF: { Type: 'CryptFilter', AuthEvent: 'DocOpen', CFM: 'AESV3', Length: 32 } },
      StmF: 'StdCF', StrF: 'StdCF',
    }) as PDFDict;
    cipher = new LiveCipher(params, fileKey);
  } else {
    const ownerRaw = legacyPassword(opts.ownerPassword);
    const keyLen = 16;
    const paddedOwner = pad32(md5Bytes(ownerRaw));
    let oKey = md5Bytes(paddedOwner);
    if (6 >= 3) for (let i = 0; i < 50; i++) oKey = md5Bytes(oKey);
    oKey = oKey.subarray(0, keyLen);
    const userRaw = legacyPassword(opts.userPassword);
    let O = rc4(oKey, paddedOwner);
    for (let i = 1; i <= 19; i++) O = rc4(oKey.map((b) => b ^ i), O);
    const params = { V: 4, R: 4, keyLength: keyLen, O, U: EMPTY, OE: EMPTY, UE: EMPTY, P: permissions, encryptMetadata: true, stmMethod: 'AESV2', strMethod: 'AESV2', id0 };
    let key = md5Bytes(concat(pad32(userRaw), O, u32(permissions), id0));
    if (4 >= 3) for (let i = 0; i < 50; i++) key = md5Bytes(key.subarray(0, keyLen));
    key = key.subarray(0, keyLen);
    const U = rc4(key, PADDING);
    let uHash = md5Bytes(concat(PADDING, id0));
    if (4 >= 3) for (let i = 1; i <= 19; i++) uHash = md5Bytes(uHash.subarray(0, keyLen));
    params.U = concat(rc4(uHash.subarray(0, keyLen), PADDING), rand(16));
    dict = context.obj({
      Filter: 'Standard', V: 4, R: 4, Length: 128, P: permissions,
      O: asHex(O), U: asHex(params.U), EncryptMetadata: true,
      CF: { StdCF: { Type: 'CryptFilter', AuthEvent: 'DocOpen', CFM: 'AESV2', Length: 16 } },
      StmF: 'StdCF', StrF: 'StdCF',
    }) as PDFDict;
    cipher = new LiveCipher(params, key);
  }

  const encRef = context.register(dict);
  context.trailerInfo.Encrypt = encRef;
  const seen = new WeakSet<object>();
  const entries = context.enumerateIndirectObjects();
  for (let i = 0; i < entries.length; i++) {
    const [ref, obj] = entries[i];
    if (ref === encRef) continue;
    const transform = (data: Uint8Array, kind: 'stream' | 'string') =>
      cipher.encrypt(data, ref.objectNumber, ref.generationNumber, kind);
    if (obj instanceof PDFStream) {
      const newDict = await transformObject(obj.dict, transform, seen) as PDFDict;
      const contents = obj instanceof PDFRawStream ? obj.contents : obj.getContents();
      context.assign(ref, PDFRawStream.of(newDict, skipStream(newDict, cipher) ? contents : await transform(contents, 'stream')));
    } else {
      context.assign(ref, await transformObject(obj, transform, seen));
    }
  }
  return PDFWriter.forContext(context, Infinity).serializeToBuffer();
}

interface DecryptParams {
  V: number; R: number; keyLength: number; O: Uint8Array; U: Uint8Array;
  OE: Uint8Array; UE: Uint8Array; P: number; encryptMetadata: boolean;
  stmMethod: string; strMethod: string; id0: Uint8Array;
}

function eq(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function computeFileKeyLegacy(params: DecryptParams, password: Uint8Array): Uint8Array {
  let key = md5Bytes(concat(pad32(password), params.O, u32(params.P), params.id0));
  if (params.R >= 3) for (let i = 0; i < 50; i++) key = md5Bytes(key.subarray(0, params.keyLength));
  return key.subarray(0, params.keyLength);
}
function computeU(params: DecryptParams, key: Uint8Array): Uint8Array {
  if (params.R === 2) return rc4(key, PADDING);
  let h = md5Bytes(concat(PADDING, params.id0));
  if (params.R >= 3) for (let i = 1; i <= 19; i++) h = md5Bytes(h.subarray(0, params.keyLength));
  return rc4(h.subarray(0, params.keyLength), PADDING);
}
function ownerPasswordLegacy(params: DecryptParams, password: Uint8Array): Uint8Array {
  let h = md5Bytes(pad32(md5Bytes(pad32(password))));
  if (params.R >= 3) for (let i = 0; i < 50; i++) h = md5Bytes(h);
  h = h.subarray(0, params.keyLength);
  if (params.R === 2) return rc4(h, params.O.slice(0, 32));
  let r: Uint8Array = params.O.slice(0, 32);
  for (let i = 19; i >= 0; i--) r = rc4(h.map((b) => b ^ i), r);
  return r;
}

async function authenticate(params: DecryptParams, password: string): Promise<{ key: Uint8Array; as: 'user' | 'owner' } | null> {
  if (params.R <= 4) {
    const pw = legacyPassword(password);
    const userKey = computeFileKeyLegacy(params, pw);
    if (eq(computeU(params, userKey), params.U.subarray(0, userKey.length))) return { key: userKey, as: 'user' };
    const ownerPw = ownerPasswordLegacy(params, pw);
    const ownerKey = computeFileKeyLegacy(params, ownerPw);
    if (eq(computeU(params, ownerKey), params.U.subarray(0, ownerKey.length))) return { key: ownerKey, as: 'owner' };
    return null;
  }
  const pw = userPasswordBytes(password);
  if (params.U.length < 48 || params.O.length < 48) return null;
  const uHash = await hash6(params.R, pw, params.U.subarray(32, 40), EMPTY);
  if (eq(uHash, params.U.subarray(0, 32))) {
    const key = await hash6(params.R, pw, params.U.subarray(40, 48), EMPTY);
    return { key: await aesDecrypt(await importAes(key), ZERO16, params.UE.subarray(0, 32)), as: 'user' };
  }
  const oHash = await hash6(params.R, pw, params.O.subarray(32, 40), params.U);
  if (eq(oHash, params.O.subarray(0, 32))) {
    const key = await hash6(params.R, pw, params.O.subarray(40, 48), params.U);
    return { key: await aesDecrypt(await importAes(key), ZERO16, params.OE.subarray(0, 32)), as: 'owner' };
  }
  return null;
}

export async function decryptPdfLive(pdfBytes: Uint8Array, password: string): Promise<{ bytes: Uint8Array; as: 'user' | 'owner'; algorithm: string }> {
  const objStms: Array<{ ref: PDFRef; at: number; stream: PDFRawStream }> = [];
  const offsets = new Map<string, number>();
  const endobjKeyword = [...'endobj'].map((c) => c.charCodeAt(0));
  const parser = PDFParser.forBytesWithOptions(pdfBytes, Infinity, false) as any;
  parser.parseIndirectObject = async function () {
    const at = this.bytes.offset();
    const ref = this.parseIndirectObjectHeader();
    this.skipWhitespaceAndComments();
    const obj = this.parseObject();
    this.skipWhitespaceAndComments();
    this.matchKeyword(endobjKeyword);
    const type = obj instanceof PDFRawStream ? obj.dict.get(PDFName.of('Type')) : undefined;
    if (type === PDFName.of('ObjStm')) objStms.push({ ref, at, stream: obj });
    else if (type === PDFName.of('XRef')) PDFXRefStreamParser.forStream(obj).parseIntoContext();
    else { this.context.assign(ref, obj); offsets.set(ref.tag, at); }
    return ref;
  };
  const ctx: PDFContext = await parser.parseDocument();
  const trailerEnc = ctx.trailerInfo.Encrypt;
  const encVal = trailerEnc instanceof PDFRef ? ctx.lookup(trailerEnc) : trailerEnc;
  if (!(encVal instanceof PDFDict)) throw new Error("This PDF isn’t password-protected.");
  const get = (key: string) => encVal.get(PDFName.of(key));
  const num = (key: string) => (get(key) instanceof PDFNumber ? (get(key) as PDFNumber).asNumber() : 0);
  const bytesOf = (key: string): Uint8Array => {
    const v = get(key);
    return v instanceof PDFHexString || v instanceof PDFString ? readString(v) : EMPTY;
  };
  const idRaw = ctx.trailerInfo.ID;
  const idArr = idRaw instanceof PDFRef ? ctx.lookup(idRaw) : idRaw;
  const id0 = idArr instanceof PDFArray && idArr.size() > 0 ? readString(idArr.get(0) as PDFHexString | PDFString) : EMPTY;
  const V = num('V');
  const R = num('R');
  const keyLength = V >= 5 ? 32 : R === 2 ? 5 : Math.max(5, Math.min(16, Math.floor((num('Length') || 40) / 8)));
  let stmMethod = 'RC4';
  if (V >= 4) {
    const cf = get('CF');
    const cfName = get('StmF')?.toString().replace(/^\//, '');
    const std = cf instanceof PDFDict && cfName ? cf.lookup(PDFName.of(cfName)) : undefined;
    const cfm = std instanceof PDFDict ? std.get(PDFName.of('CFM'))?.toString().replace(/^\//, '') : '';
    stmMethod = cfm === 'AESV3' ? 'AESV3' : cfm === 'AESV2' ? 'AESV2' : cfm === 'V2' ? 'RC4' : 'None';
  }
  const strMethod = V >= 4 ? (get('StrF')?.toString().replace(/^\//, '') === 'Identity' ? 'None' : stmMethod) : stmMethod;
  const em = get('EncryptMetadata');
  const params: DecryptParams = {
    V, R, keyLength, O: bytesOf('O'), U: bytesOf('U'), OE: bytesOf('OE'), UE: bytesOf('UE'),
    P: num('P'), encryptMetadata: !(em instanceof PDFBool) || em.asBoolean(),
    stmMethod, strMethod, id0,
  };
  const auth = await authenticate(params, '');
  const found = auth ?? (password ? await authenticate(params, password) : null);
  if (!found) throw new Error(password ? "That password isn’t correct for this PDF." : 'This PDF needs a password to open.');
  const cipher = new LiveCipher(params, found.key);
  const seen = new WeakSet<object>();
  const entries = ctx.enumerateIndirectObjects();
  for (let i = 0; i < entries.length; i++) {
    const [ref, obj] = entries[i];
    if (trailerEnc instanceof PDFRef && ref === trailerEnc) continue;
    const transform = (data: Uint8Array, kind: 'stream' | 'string') =>
      cipher.decrypt(data, ref.objectNumber, ref.generationNumber, kind);
    if (obj instanceof PDFStream) {
      const newDict = (await transformObject(obj.dict, transform, seen)) as PDFDict;
      const contents = obj instanceof PDFRawStream ? obj.contents : obj.getContents();
      ctx.assign(ref, PDFRawStream.of(newDict, skipStream(newDict, cipher) ? contents : await transform(contents, 'stream')));
    } else {
      ctx.assign(ref, await transformObject(obj, transform, seen));
    }
  }
  objStms.sort((a, b) => a.at - b.at);
  const origAssign = ctx.assign.bind(ctx);
  try {
    for (const item of objStms) {
      const contents = await cipher.decrypt(item.stream.contents, item.ref.objectNumber, item.ref.generationNumber, 'stream');
      ctx.assign = (ref: PDFRef, obj: PDFObject) => {
        const at = offsets.get(ref.tag);
        if (at === undefined || at < item.at) origAssign(ref, obj);
      };
      try {
        PDFXRefStreamParser.forStream(PDFRawStream.of(item.stream.dict, contents)).parseIntoContext();
      } catch {}
    }
  } finally {
    ctx.assign = origAssign;
  }
  if (trailerEnc instanceof PDFRef) ctx.delete(trailerEnc);
  ctx.trailerInfo.Encrypt = undefined;
  if (!ctx.trailerInfo.Root) throw new Error('This PDF is damaged: its page tree couldn’t be found.');
  return {
    bytes: await PDFStreamWriter.forContext(ctx, Infinity, true, 50).serializeToBuffer(),
    as: found.as,
    algorithm: stmMethod === 'AESV3' ? 'AES-256' : stmMethod === 'AESV2' ? 'AES-128' : `RC4 ${8 * keyLength}-bit`,
  };
}
