assert.equal(magicQuota('魔術師','魔術師系',1,0),4);
assert.equal(magicQuota('魔術師','魔術師系',3,0),5);
assert.equal(magicQuota('魔術師','魔術師系',13,0),10);
assert.equal(magicQuota('魔術師','魔術師系',2,1),0);
assert.equal(magicQuota('司教','僧侶系',5,0),4);
addDemo(state);let p=state.roster.find(p=>p.job==='魔術師');p.lv=1;p.transfers=0;p.quotaMigrated221=false;p.magicUses['魔術師系'][0]=1;p.magicRemaining['魔術師系'][0]=0;upgradeMagic221(p);assert.equal(p.magicUses['魔術師系'][0],4);assert.equal(p.magicRemaining['魔術師系'][0],3);upgradeMagic221(p);assert.equal(p.magicRemaining['魔術師系'][0],3);p.job='戦士';p.transfers=1;p.quotaMigrated221=false;p.magicUses['魔術師系'][0]=2;p.magicRemaining['魔術師系'][0]=1;upgradeMagic221(p);assert.equal(p.magicUses['魔術師系'][0],2);assert.equal(p.magicRemaining['魔術師系'][0],1);
