import {RULES,sharedPoints,startAptitude,procChance,factorGeneration,optimizeParents,planGrandparents} from './inheritance.mjs';
function check(ok,msg){if(!ok)throw Error(msg)}
function selftest(f){
 const eq=(a,b)=>check(JSON.stringify(a)===JSON.stringify(b),"test expected "+JSON.stringify(b)+" got "+JSON.stringify(a));
 const close=(a,b)=>check(Math.abs(a-b)<1e-10,"numeric mismatch");
 const result=optimizeParents(f);
 eq(result.evaluated,1);eq(result.results.length,1);
 const r=result.results[0];eq(r.parentAffinity,[46,43]);eq(r.grandparentAffinity,[[13,10],[10,10]]);eq(r.totalAffinityCandidate,76);
 close(r.goals[0].oneEventEstimate,.09*1.46);close(r.goals[0].twoEventEstimate,1-(1-.09*1.46)**2);
 eq(r.goals[1].startStars,3);eq(r.goals[1].value,1);
 eq(startAptitude("G",18),"C");eq(startAptitude("B",1),"A");eq(startAptitude("A",18),"A");
 eq(procChance("blue",3,100),1);eq(procChance("red",1,0,"two"),.02);
 eq(factorGeneration("blue",{stat:600}).stars,[.45,.5,.05]);
 close(factorGeneration("white",{rating:18000,copies:6,learnedTier:"gold"}).selection,.70);
 const copy=JSON.parse(JSON.stringify(f));copy.candidates[0].borrowed=true;eq(optimizeParents(copy).rejected,1);
 const future=JSON.parse(JSON.stringify(f));future.training.characters.A.availability="source_scheduled";eq(optimizeParents(future).rejected,1);
 const jp=JSON.parse(JSON.stringify(f));jp.training.server="JP";eq(optimizeParents(jp).rejected,1);
 const current={...f,mode:"current"};eq(optimizeParents(current).rejected,1);
 const missing=JSON.parse(JSON.stringify(f));delete missing.extra.KR.membership.C;eq(optimizeParents(missing).rejected,1);
 const no=JSON.parse(JSON.stringify(f));no.goals=[{factorId:"u",type:"parentUnique",weight:1,required:true}];eq(optimizeParents(no).unmet,1);
 eq(sharedPoints(f.extra.KR,["T","T","A"]),0);
 return "20 assertions passed";
}
const fixture={
  "training": {
    "server": "KR",
    "asOf": "2026-12-07",
    "patchId": null,
    "characters": {
      "T": {
        "characterId": "T",
        "availability": "source_released",
        "releaseDate": "2020-01-01"
      },
      "A": {
        "characterId": "A",
        "availability": "source_released",
        "releaseDate": "2020-01-01"
      },
      "B": {
        "characterId": "B",
        "availability": "source_released",
        "releaseDate": "2020-01-01"
      },
      "C": {
        "characterId": "C",
        "availability": "source_released",
        "releaseDate": "2020-01-01"
      },
      "D": {
        "characterId": "D",
        "availability": "source_released",
        "releaseDate": "2020-01-01"
      },
      "E": {
        "characterId": "E",
        "availability": "source_released",
        "releaseDate": "2020-01-01"
      },
      "F": {
        "characterId": "F",
        "availability": "source_released",
        "releaseDate": "2020-01-01"
      }
    }
  },
  "extra": {
    "asOf": "2026-12-07",
    "KR": {
      "membership": {
        "T": [
          "g"
        ],
        "A": [
          "g"
        ],
        "B": [
          "g"
        ],
        "C": [
          "g"
        ],
        "D": [
          "g"
        ],
        "E": [
          "g"
        ],
        "F": [
          "g"
        ]
      },
      "relationWeights": {
        "g": 10
      }
    },
    "shared": {
      "factors": {
        "s": {
          "category": "skill"
        },
        "r": {
          "category": "red"
        },
        "u": {
          "category": "green"
        }
      }
    }
  },
  "targetCardId": "T",
  "goals": [
    {
      "factorId": "s",
      "type": "inherit",
      "weight": 1,
      "required": true
    },
    {
      "factorId": "r",
      "type": "startStars",
      "weight": 2,
      "minStars": 3
    }
  ],
  "candidates": [
    {
      "instanceId": "a",
      "cardId": "A",
      "borrowed": false,
      "g1Wins": [
        "race1",
        "race1"
      ],
      "factors": [
        {
          "id": "s",
          "kind": "white",
          "stars": 3
        },
        {
          "id": "r",
          "kind": "red",
          "stars": 3
        }
      ],
      "grandparents": [
        {
          "instanceId": "c",
          "cardId": "C",
          "g1Wins": [
            "race1"
          ],
          "factors": []
        },
        {
          "instanceId": "d",
          "cardId": "D",
          "g1Wins": [],
          "factors": []
        }
      ]
    },
    {
      "instanceId": "b",
      "cardId": "B",
      "borrowed": true,
      "g1Wins": [
        "race1"
      ],
      "factors": [],
      "grandparents": [
        {
          "instanceId": "e",
          "cardId": "E",
          "g1Wins": [],
          "factors": []
        },
        {
          "instanceId": "f",
          "cardId": "F",
          "g1Wins": [],
          "factors": []
        }
      ]
    }
  ]
};
console.log(selftest(fixture));

const plan=planGrandparents({"training":{"server":"KR","asOf":"2026-12-07","characters":{"T":{"characterId":"T","availability":"source_released","releaseDate":"2020-01-01"},"A":{"characterId":"A","availability":"source_released","releaseDate":"2020-01-01"},"C":{"characterId":"C","availability":"source_released","releaseDate":"2020-01-01"},"D":{"characterId":"D","availability":"source_released","releaseDate":"2020-01-01"},"E":{"characterId":"E","availability":"source_released","releaseDate":"2020-01-01"}}},"extra":{"asOf":"2026-12-07","KR":{"membership":{"T":["g"],"A":["g"],"C":["g"],"D":["g"],"E":["g"]},"relationWeights":{"g":10}},"shared":{"factors":{"s":{}}}},"targetCardId":"T","parentCardId":"A","pool":[{"instanceId":"c","cardId":"C","borrowed":false,"factors":[{"id":"s","stars":3}]},{"instanceId":"d","cardId":"D","borrowed":true,"factors":[]},{"instanceId":"e","cardId":"E","borrowed":true,"factors":[{"id":"s","stars":2}]}],"goals":[{"factorId":"s","weight":1}],"affinityWeight":0.1});
check(plan.evaluated===2&&plan.results[0].grandparents.join('|')==='c|e'&&plan.results[0].score===7,'grandparent planner');
console.log('grandparent planner passed');
