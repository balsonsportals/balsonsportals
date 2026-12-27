/* Invented papers of vendors for the tests and the manual: the signed QR code of an e-invoice, and the size by which the stand-in for Google knows a picture. */
const part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
/** The text of the QR code on an e-invoice. The signature is invented, because the portal does not check it. */
export const signedCode = d => [part({ alg: 'RS256' }), part({ iss: 'NIC', data: JSON.stringify({ SellerGstin: d.gstin, BuyerGstin: d.buyer || '', DocNo: d.billNo, DocTyp: 'INV', DocDt: d.day, TotInvVal: d.total, ItemCnt: d.items || 1, MainHsnCode: '8205', Irn: 'ab12'.repeat(16) }) }), 'c2FtcGxl'].join('.');
/** The size of a JPG, for example "600x800". */
export const sizeOf = b => { for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) return b.readUInt16BE(i + 7) + 'x' + b.readUInt16BE(i + 5); };
