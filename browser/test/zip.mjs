import assert from 'node:assert/strict';

// Walk every local entry independently. ResourcePack uses STORE with no data descriptors.
export function unzip(zip) {
  const result=new Map();
  let head=0;
  while (zip.readUInt32LE(head)===0x04034b50) {
    assert.equal(zip.readUInt16LE(head+8),0);
    const nameLength=zip.readUInt16LE(head+26), extra=zip.readUInt16LE(head+28);
    const start=head+30+nameLength+extra;
    const name=zip.toString('utf8',head+30,head+30+nameLength);
    assert.ok(!result.has(name) && /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[A-Za-z]+$/.test(name));
    const finish=start+zip.readUInt32LE(head+18);
    result.set(name,zip.subarray(start,finish));
    head=finish;
  }
  assert.equal(zip.readUInt32LE(head),0x02014b50);
  assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length-12),result.size);
  return result;
}
