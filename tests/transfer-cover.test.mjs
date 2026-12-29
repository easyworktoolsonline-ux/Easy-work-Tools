import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, duration } from '../assets/transfer-time.js';
import { publicVideo } from '../assets/tiktok-cover.js';

test('decimal size, speed and realistic transfer time', () => {
  assert.equal(estimate(1,'GB',100,'Mbps',100,0).seconds,80);
  assert.equal(estimate(1,'GB',100,'Mbps',80,50).seconds,50);
  assert.equal(estimate(1,'GB',1,'Gbps',100,0).seconds,8);
  assert.equal(estimate(1,'MB',1000,'Kbps',100,0).seconds,8);
  assert.equal(estimate(1,'GB',10,'MB/s',100,0).seconds,100);
  assert.equal(estimate(10,'GiB',2,'MiB/s',100,0).seconds,5120);
  assert.equal(estimate(1,'TB',1,'Mbps',90,100).seconds,0);
  assert.equal(duration(0),'Complete');
  assert.equal(duration(0.01),'Under 1 sec');
  assert.equal(duration(59.9),'1 min');
  assert.equal(duration(90061),'1 day 1 hr 1 min 1 sec');
});
test('reject missing, out-of-range and unsupported values', () => {
  for(const index of [0,2,4,5]) {
    for(const invalid of ['',NaN,Infinity,-1,index===5?101:0]) {
      const args=[1,'GB',100,'Mbps',90,0];
      args[index]=invalid;
      assert.throws(()=>estimate(...args));
    }
  }
  assert.throws(()=>estimate(1,'GB',100,'Mbps',101,0));
  assert.throws(()=>estimate(1,'GB',100,'bad',90,0));
});
test('TikTok links keep video IDs and discard tracking parameters', () => {
  const full='https://www.tiktok.com/@creator/video/1234567890123456789';
  assert.equal(publicVideo(full+'?share=foo#x'),full);
  assert.equal(publicVideo('https://vm.tiktok.com/AbCd1/'),'https://vm.tiktok.com/AbCd1/');
  assert.equal(publicVideo('https://www.tiktok.com/t/Zabc123/'),'https://www.tiktok.com/t/Zabc123/');
  for (const invalid of ['', 'https://tiktok.com/', 'https://example.net/@a/video/123',
    'https://www.tiktok.com.evil.org/@x/video/123', 'https://vm.tiktok.com@evil.org/x',
    'https://www.tiktok.com/@abc', 'javascript:alert(1)', 'https://www.tiktok.com:8080/t/foo/']) {
    assert.throws(()=>publicVideo(invalid));
  }
});
import { onRequestGet } from '../functions/api/thumbnail.js';

test('TikTok metadata fallback reads escaped cover for the requested public video only', async t => {
  const url = 'https://www.tiktok.com/@sample/video/1234567890123456789';
  const image = 'https://p19-common-sign.tiktokcdn.com/public/cover.jpg?a=1&b=2';
  const item = { id:'1234567890123456789', video:{cover:image}, author:{privateAccount:false} };
  t.mock.method(globalThis,'fetch',async target=>{
    if (String(target).includes('/oembed?')) return Response.json({type:'video'});
    const state = {__DEFAULT_SCOPE__:{'webapp.video-detail':{itemInfo:{itemStruct:item}}}};
    return new Response('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">'+
      JSON.stringify(state).replaceAll('/','\\u002F')+'</script>');
  });
  async function lookup() {
    return (await onRequestGet({request:new Request('https://easyworktools.online/api/thumbnail?url='+encodeURIComponent(url))})).json();
  }
  assert.equal((await lookup()).image,image);
  item.privateItem=true;
  assert.equal((await lookup()).ok,false);
  item.privateItem=false;
  item.id='456';
  assert.equal((await lookup()).ok,false);
  item.id='1234567890123456789';
  item.video.cover='https://example.org/unapproved.jpg';
  assert.equal((await lookup()).ok,false);
});

test('TikTok can recover from non-JSON embed metadata using the public video page', async t => {
  const image = 'https://p19-common-sign.tiktokcdn.com/public/cover.jpg';
  const target = 'https://www.tiktok.com/@sample/video/1234567890123456789';
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    if (url.includes('/oembed?')) return new Response('<html>Unavailable</html>');
    return new Response('<meta property="og:image" content="' + image + '">');
  });
  const response = await onRequestGet({request:new Request('https://easyworktools.online/api/thumbnail?url='+encodeURIComponent(target))});
  assert.equal(response.status, 200);
  assert.equal((await response.json()).image, image);
  assert.equal(calls.length, 2);
  assert.equal(calls[1], target);
});

test('TikTok EU cover resolves and passes the same image proxy checks as global covers', async t => {
  const image = 'https://p16-common-sign.tiktokcdn-eu.com/video/cover.jpg?expires=1&signature=test';
  const url = 'https://www.tiktok.com/@sample/video/1234567890123456789';
  const query = (key, value) => onRequestGet({request:new Request('https://easyworktools.online/api/thumbnail?'+key+'='+encodeURIComponent(value))});
  const calls = [];
  t.mock.method(globalThis, 'fetch', async target => {
    calls.push(target);
    if (target.includes('/oembed?')) return Response.json({type:'video'});
    if (target === url) {
      const itemStruct = {id:'1234567890123456789',video:{cover:image}};
      const state = {__DEFAULT_SCOPE__:{'webapp.video-detail':{itemInfo:{itemStruct}}}};
      return new Response('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">'+JSON.stringify(state)+'</script>');
    }
    assert.equal(target,image);
    return new Response(new Uint8Array([255,216,255,224,0,16,74,70,73,70,0,1,1,0,255,217]),{headers:{'Content-Type':'image/jpeg'}});
  });
  const result = await (await query('url',url)).json();
  assert.equal(result.image,image);
  const response = await query('img',result.image);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Content-Type'),'image/jpeg');
  for(const bad of ['https://tiktokcdn-eu.com.example.org/a.jpg','https://eviltiktokcdn-eu.com/a.jpg',
    'http://p16-common-sign.tiktokcdn-eu.com/cover.jpg','https://p16-common-sign.tiktokcdn-eu.com:8888/a.jpg']) {
    assert.equal((await query('img',bad)).status,400);
  }
  assert.equal(calls.length,3);
});
