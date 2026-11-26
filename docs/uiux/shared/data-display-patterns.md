# Data Display Patterns

Scope: shared (Part A11)
Last updated: 2026-11-18
Status: Confirmed

## 1. How to read this file

This file fixes how a list, a filter, a date, a number, and a name read.
A6 holds the table rules. This file holds the data rules.
A role list links here and does not restate a pattern.

## 2. Tables

- A table holds four to six columns on the desk. More columns move to the detail.
- A number column aligns right.
- A date column aligns left.
- A status column holds a badge.
- A name column sorts by the last name.
- The header stays at the top of a long list.

## 3. Long lists

- 20 rows on the desk.
- 10 rows on the phone.
- The page header and the filter bar stay.
- The table header sticks.
- The pagination sits at the bottom.
- The bottom bar stays on the phone.

## 4. Filters

- The desk holds a filter bar under the page header.
- Every control in the filter bar has one height: the input, the select, and the button. The row aligns on the top edge, so the labels sit on one line.
- A filter select opens the styled list. It does not open the browser list. The list shows a check mark on the chosen value.
- The phone holds a "Filters" button that opens a bottom sheet.
- An applied filter shows as a chip.
- The chip holds an "x" to remove it.
- "Clear all" clears every filter.
- The filter bar shows the active count, "Filters (2)".
- The URL holds the filters. A shared link opens the same view.
- The count updates with the filter.
- A filter with no result shows the no-results state.

## 5. Search

- One search box.
- The search waits 300 ms after typing.
- A clear button sits at the right.
- The result count sits under the box.
- The no-results state names the term and offers "Clear search".
- The search covers the name and the ID at least.
- A role file names the other fields that the search covers.

## 6. Sorting

- One column sorts at a time.
- An arrow shows the direction.
- The default is the newest first.
- A name column sorts by the last name.
- A status column sorts by the workflow order, not the alphabet.
- The sort sits in the URL.

## 7. Pagination

- 20 rows on the desk and 10 on the phone.
- The page size is 20, 50, or 100 on the desk, and 10, 20, or 50 on the phone.
- The line says "Showing 1-20 of 120".
- The controls hold Previous, the page numbers, and Next.
- The page numbers stop at five. The rest sit under "...".
- The page sits in the URL.
- The last page shows the last row.

## 8. Dates

- The date is "12 Nov 2026".
- The time is "2:30 PM".
- The time zone is Asia/Manila for every user.
- A range is "12 Nov 2026 to 18 Nov 2026".
- A recent item holds a hint: "Today, 2:30 PM", "Yesterday, 9:00 AM", or "2 hours ago".
- The full date sits in the detail and in the export.
- The date input shows "DD MMM YYYY" and a calendar button.

## 9. Numbers and minutes

- A number holds a comma: "1,250".
- A duration is "2 h 30 min".
- The report shows the total minutes, "150 min".
- No decimal for a duration.
- A grade holds two decimals: "1.25".
- A percent holds the sign: "85%".
- A negative value holds the sign: "-2 h".

## 10. Names

- The page shows "Juan Dela Cruz".
- The sort uses the last name.
- The export shows "Dela Cruz, Juan".
- A suffix stays: "Juan Dela Cruz Jr.".
- A long name wraps to two lines on the phone.
- The desk cuts the cell at 40 characters and shows the full name in the detail.
- The search matches the first name, the last name, and the full name.
- The student ID sits in its own column.

## 11. Open questions and risks

- Risk: a long company name cuts the table. The detail holds the full name.
- Risk: a name with one word. The sort uses that word.
- Risk: a user in another time zone. The portal shows Asia/Manila for all.
