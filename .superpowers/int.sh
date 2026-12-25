#!/bin/bash
# runs lint, types, unit and integration (given pattern) in parallel
cd /d/AI/backend
npx eslint "{src,test}/**/*.ts" >/tmp/l.log 2>&1 & a=$!
npx tsc --noEmit -p . >/tmp/t.log 2>&1 & b=$!
npm run -s test -- --passWithNoTests >/tmp/u.log 2>&1 & c=$!
npm run -s test:int -- $1 >/tmp/i.log 2>&1 & d=$!
r=0
wait $a || { r=1; tail -n 30 /tmp/l.log; }
wait $b || { r=1; tail -n 30 /tmp/t.log; }
wait $c || r=1; tail -n ${2:-40} /tmp/u.log
wait $d || r=1; grep -E "✓|✕|●|Expected|Received|Error|^Tests|rejects" /tmp/i.log | head -${2:-70}
exit $r
