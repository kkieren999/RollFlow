const M=require('../school-sandbox.js');
function capacitySchool(){
 const days=[];for(let d=new Date('2026-01-01T12:00:00Z');days.length<250;d.setUTCDate(d.getUTCDate()+1))if(d.getUTCDay()>0&&d.getUTCDay()<6)days.push({date:d.toISOString().slice(0,10),day:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getUTCDay()]});
 const sources={students:'Student Name,EQ ID,Roll Class,Year\n',memberships:'EQID,Class_Name\n',timetable:M.SAMPLE.timetable.split('\n')[0]+'\n'};
 for(let i=0;i<2000;i++){sources.students+='"Fictional, Student '+i+'",P6-S'+i+',7A,7\n';sources.memberships+='P6-S'+i+',P6-C'+Math.floor(i/10)+'\n'}
 for(const day of days)for(let c=0;c<200;c++){const teacher=Math.floor(c/2),period=c%2;const date=day.date.split('-').reverse().join('/');sources.timetable+='P6-C'+c+',Subject '+(c%10)+',7,'+day.day+','+date+',P'+(period+1)+','+(period?'10:20,11:20':'09:00,10:00')+',P6-T'+teacher+',,P6-CODE'+teacher+',Fictional,Teacher '+teacher+',P6-R'+teacher+',Fictional room\n'}
 let model=M.preparePublication(null,M.build(sources),{name:'Phase 6 fictional capacity school',year:2026});model={...model,staff:model.staff.map(p=>({...p,active:true,changed:true}))};
 const index=M.schoolIndex(model);for(const l of model.lessons.slice(0,2000)){model.attendance[l.key]=Object.fromEntries((index.byClass.get(l.code)||[]).map((p,i)=>[p.id,i%9===0?'Absent':i%5===0?'Late':'Present']));model.attendanceReceipts[l.key]={staffId:l.staff,at:l.date+'T00:15:00.000Z',relief:false}}
 return model;
}
module.exports={capacitySchool};
