import { BlockList, isIP } from 'node:net';

export function createNetworkResolver(cidrs = '') {
  const trusted = new BlockList();
  for (const cidr of cidrs.split(',').filter(Boolean)) {
    const [address, bits, ...extra] = cidr.split('/');
    const family = isIP(address);
    if (
      !family ||
      extra.length ||
      !/^\d+$/.test(bits ?? '') ||
      Number(bits) < 1 ||
      Number(bits) > (family === 4 ? 32 : 128)
    )
      throw new Error('Invalid DARO_STOREFRONT_TRUST_PROXY_CIDRS');
    trusted.addSubnet(address, Number(bits), family === 4 ? 'ipv4' : 'ipv6');
  }
  const normalize = (ip) =>
    ip.startsWith('::ffff:') && isIP(ip.slice(7)) === 4 ? ip.slice(7) : ip;
  return (remoteAddress, forwarded) => {
    const peer = normalize(remoteAddress ?? '');
    if (!isIP(peer)) throw new Error('Missing client network');
    const chain =
      typeof forwarded === 'string' ? forwarded.split(',').map((ip) => normalize(ip.trim())) : [];
    let current = peer;
    for (let i = chain.length - 1; i >= 0; i--) {
      if (!trusted.check(current, isIP(current) === 4 ? 'ipv4' : 'ipv6')) break;
      if (!isIP(chain[i])) throw new Error('Invalid forwarded network');
      current = chain[i];
    }
    return current;
  };
}
