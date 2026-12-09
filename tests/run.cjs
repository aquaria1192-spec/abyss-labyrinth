const {spawnSync}=require('child_process'),path=require('path');for(const name of ['legacy','combat','magic','chests','items','floors','all-spells','regressions','rescue','navigation','balance','journey','bosses','magic-quota221','town222','dual223','defeat224']){let result=spawnSync(process.execPath,[path.join(__dirname,'harness.cjs'),path.join(__dirname,name+'.js')],{stdio:'inherit'});if(result.status!==0)process.exit(result.status||1)}

let cloud=spawnSync(process.execPath,[path.join(__dirname,'cloud-policy.mjs')],{stdio:'inherit'});if(cloud.status!==0)process.exit(cloud.status||1);
