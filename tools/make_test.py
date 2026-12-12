#!/usr/bin/env python3
"""
Turn a question file into a quiz test.

Usage:
  python3 tools/make_test.py SOURCE.txt TEST_ID "Title" MINUTES

SOURCE.txt lines look like:  LEVEL~Question~OptA~OptB~OptC~OptD~AnswerLetter~Explanation
  - Lines starting with # and blank lines are ignored.
  - In a question, @@ starts a new code line (the first part is the stem). A line "---" is skipped.
  - @T@ stands for a literal ~ character.

Writes:
  tests/TEST_ID.json            public: questions and options only (commit this)
  tests/index.json              public: list of tests (commit this)
  private/TEST_ID.keys.tsv      PRIVATE: paste into the Keys tab (never commit)
  private/TEST_ID.test-row.tsv  PRIVATE: paste into the Tests tab
Options and question order are shuffled once, with a fixed seed.
"""
import json, os, random, sys

def main():
    if len(sys.argv) != 5:
        print(__doc__); sys.exit(1)
    src, tid, title, minutes = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    rng = random.Random(tid)
    items = []
    for ln, line in enumerate(open(src, encoding='utf-8'), 1):
        if line.startswith('#') or not line.strip():
            continue
        p = line.rstrip('\n').split('~')
        if len(p) != 8:
            sys.exit(f'{src}:{ln}: expected 8 fields, found {len(p)}')
        _, q, a, b, c, d, ans, exp = p
        if ans not in 'ABCD' or len(ans) != 1:
            sys.exit(f'{src}:{ln}: answer must be A, B, C or D')
        parts = [x.replace('@T@', '~') for x in q.split('@@')]
        stem, code = parts[0], [x for x in parts[1:] if x.strip() != '---']
        opts = [x.replace('@T@', '~') for x in (a, b, c, d)]
        correct = opts['ABCD'.index(ans)]
        rng.shuffle(opts)
        item = {'q': stem, 'options': opts}
        if code:
            item['code'] = '\n'.join(code)
        items.append((item, opts.index(correct), exp.replace('\t', ' ').replace('@T@', '~')))
    rng.shuffle(items)
    qs = [i[0] for i in items]
    os.makedirs(os.path.join(root, 'tests'), exist_ok=True)
    os.makedirs(os.path.join(root, 'private'), exist_ok=True)
    with open(os.path.join(root, 'tests', tid + '.json'), 'w', encoding='utf-8') as f:
        json.dump({'id': tid, 'title': title, 'minutes': minutes, 'questions': qs}, f, ensure_ascii=False, indent=1)
    with open(os.path.join(root, 'private', tid + '.keys.tsv'), 'w', encoding='utf-8') as f:
        for n, (_, ai, exp) in enumerate(items, 1):
            f.write(f'{tid}\t{n}\t{ai}\t{exp}\n')
    with open(os.path.join(root, 'private', tid + '.test-row.tsv'), 'w', encoding='utf-8') as f:
        f.write(f'{tid}\t{minutes}\n')
    idx_path = os.path.join(root, 'tests', 'index.json')
    idx = json.load(open(idx_path, encoding='utf-8')) if os.path.exists(idx_path) else []
    idx = [t for t in idx if t['id'] != tid] + [{'id': tid, 'title': title, 'minutes': minutes, 'count': len(qs)}]
    json.dump(idx, open(idx_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    # combined files, so everything can be pasted into the sheet in one go
    import glob
    for suffix, out in (('.keys.tsv', 'ALL-keys.tsv'), ('.test-row.tsv', 'ALL-tests.tsv')):
        with open(os.path.join(root, 'private', out), 'w', encoding='utf-8') as f:
            for p in sorted(glob.glob(os.path.join(root, 'private', '*' + suffix))):
                f.write(open(p, encoding='utf-8').read())
    print(f'Built {tid}: {len(qs)} questions, {minutes} min')
    print('  Paste private/ALL-keys.tsv into the Keys tab (from A2) and private/ALL-tests.tsv into the Tests tab (from A2).')

main()
