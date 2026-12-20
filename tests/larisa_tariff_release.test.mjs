import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const script=read("city-tariff-cutover.js");
const at=Date.parse(script.match(/const larisaEffectiveAt = Date.parse\("([^"]+)"\)/)[1]);
test("one timestamp selects the new terms, charter and food tariff while archives remain accessible",()=>{
 for(const [pathname,next,previous] of [["service-terms","service-terms-v1.8-2026-12-04.html","service-terms-v1.7-2026-11-15.html"],
  ["consumer-charter","consumer-charter-v1.7-2026-12-04.html","consumer-charter-v1.6-2026-11-15.html"],
  ["food-tariff","food-tariff-2026-12-04.html",null]]){
  function visit(now,query=""){const changes=[];vm.runInNewContext(script,{Date:{parse:Date.parse,now:()=>now},URL,
   window:{location:{href:`https://dutt.gr/${pathname}.html${query}#pricing`,replace:x=>changes.push(x)}},document:{addEventListener(){}}});return changes;}
  assert.deepEqual(visit(at),[`/documents/${next}#pricing`]);
  assert.deepEqual(visit(at-1),previous?[`/documents/${previous}#pricing`]:[]);
  assert.deepEqual(visit(at,"?archive=1"),pathname==="food-tariff"?[]:[`/legal/versions/${pathname}-${pathname==="service-terms"?"v1.6":"v1.5"}-2026-11-07.html#pricing`]);
 }
});
test("dated food tariff includes the 40 agreed Larisa rows and unchanged other cities",()=>{
 const next=JSON.parse(read("documents/food-tariff-2026-12-04.json"));
 const before=JSON.parse(read("documents/food-tariff-2026-11-24.json"));
 const html=read("documents/food-tariff-2026-12-04.html");
 assert.equal(next.rows.length,40);
 for(let i=0;i<40;i++)for(const city of next.cities){assert.equal(next.rows[i].netCents[city],before.rows[i].netCents[city]-(city==="larisa"?30:0));}
 assert.match(html,/data-net-cents="330"/);assert.match(html,/data-net-cents="2970"/);
 assert.match(html,/4,09 €/);assert.match(html,/με ΦΠΑ/);
});
