// Short free notes. They give no marks.
export const NOTES = [
  {
    id: 'python-functions', skill: 'Python', title: 'Functions: arguments, defaults and return',
    content: [
      'The names in the brackets of `def total(orders, city):` are the arguments. The body uses them by the same name.',
      'When you rename an argument, rename it everywhere in the body too, or Python stops with a NameError.',
      '`def top(marks, limit=40):` gives `limit` a default, so it can be left out of the call.',
      '`len(items)` counts a list, and `sorted(items)` gives a new list in order.',
    ],
    link: 'https://docs.python.org/3/tutorial/controlflow.html#defining-functions',
  },
  {
    id: 'sql-select', skill: 'SQL', title: 'Filter, sort and group rows',
    content: [
      '`FROM` names the table, and `WHERE` keeps only the rows that match.',
      '`ORDER BY amount DESC` puts the largest first. Without DESC the smallest comes first.',
      '`GROUP BY city` makes one row for each city; `COUNT(*)` counts its rows and `SUM(amount)` adds them up.',
      '`HAVING` filters the groups, after they are made. `WHERE` filters rows, before that.',
    ],
    link: 'https://www.postgresql.org/docs/current/tutorial-sql.html',
  },
  {
    id: 'js-search', skill: 'JavaScript', title: 'A search box that finds everything',
    content: [
      'Clean the text with `query.trim().toLowerCase()`, so spaces and capital letters never hide a match.',
      '`.filter()` gives a new array and leaves the original as it was.',
      'Say so when nothing matches, instead of showing an empty page.',
    ],
    link: 'https://javascript.info/array-methods',
  },
  {
    id: 'react-lists', skill: 'React', title: 'State and keys in lists',
    content: [
      'When the new state depends on the old one, write `setCount((n) => n + 1)`.',
      'Give each item of a list a stable `key`, such as its id.',
      'Work a filtered list out while rendering. Do not keep a second copy in state.',
    ],
    link: 'https://react.dev/learn/rendering-lists',
  },
];
