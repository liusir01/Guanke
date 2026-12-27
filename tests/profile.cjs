'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const {gradeProfiles}=require('../web/study.js')
test('区分必修、专业选修和公选，模糊的重复修读不强行合并',()=>{
 const r=(code,attribute,category,points='3.4',credit='2')=>({code,attribute,category,points,credit})
 const v=gradeProfiles([r('A','必修','学科基础'),r('B','选修','专业课','2.5','1'),
   r('C','选修','公共课'),r('D','选修','专业选修课','0'),r('E','必修','专业课'),r('E','必修','专业课'),
   {...r('F','必修','专业课'),flag:'原始成绩'},r('G','必修','基础课','')])
 a.equal(v.uncertain,4)
 a.deepEqual(v.groups.map(g=>g.count),[1,2,3])
 a.equal(v.groups[2].pointCredits,5)
 a.equal(v.groups[2].total,9.3)
 a.ok(!('rank' in v.groups[0]))
})
