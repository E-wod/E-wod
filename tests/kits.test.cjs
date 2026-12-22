const test=require('node:test');
const assert=require('node:assert/strict');
const k=require('../products/kits.js');
test('all three vehicles have three styles for each independent component',()=>{
  let n=0;
  for(const vehicle of Object.keys(k.VEHICLES))
  for(const hood of Object.keys(k.STYLES))for(const front of Object.keys(k.STYLES))
  for(const skirts of Object.keys(k.STYLES))for(const rear of Object.keys(k.STYLES)){
    const c={vehicle,hood,front,skirts,rear};
    assert.deepEqual(k.parse(k.serialize(c)),c);
    for(const view of ['front','rear']){
      const plan=k.renderPlan(c,view);
      assert.equal(plan.base,'sleek');
      const visible=view==='front'?['hood','front','skirts']:['rear','skirts'];
      assert.deepEqual(Object.fromEntries(plan.layers.map(l=>[l.part,l.style])),Object.fromEntries(visible.filter(part=>c[part]!=='sleek').map(part=>[part,c[part]])));
      assert.ok(plan.layers.every(l=>l.polygon.length>=3));
    }
    n++;
  }
  assert.equal(n,243);
});
test('malformed selections fall back safely',()=>{assert.deepEqual(k.parse('?vehicle=constructor&hood=__proto__&front=bad'),{vehicle:'corvette',hood:'sleek',front:'sleek',skirts:'sleek',rear:'sleek'});});
test('quote payload contains independent parts, customer and both rendered mockups',()=>{
  const config={vehicle:'viper',hood:'sleek',front:'race',skirts:'aggressive',rear:'race'};
  const files=[{name:'front-mockup.jpg'},{name:'back-mockup.jpg'}];
  const data=k.quoteData(config,{name:' Sample ',email:'sample@example.com',notes:'Keep factory roof',honey:''},'test-kit-0001',files);
  assert.equal(data.kind,'kit');assert.equal(data.name,'Sample');assert.equal(data.product,'Carbon fiber body kit');assert.deepEqual(data.settings.config,config);assert.equal(data.settings.notes,'Keep factory roof');assert.equal(data.files,files);
});
