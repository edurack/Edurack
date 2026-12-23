# Edurack | NCERT Line by Line

## 1. Install the patch

These commands assume the patch is in the project root beside `package.json`. Use a clean branch. Run the check first and stop if it reports a conflict.

```powershell
git apply --check edurack-ncert-subject.patch
git apply edurack-ncert-subject.patch
```

Use the project's installed dependencies. For a clean checkout, run `npm ci` first. No new npm packages are required. Node 24 was used for testing.

```powershell
node --test tests/ncert-subject-import.test.ts
npm run build
```

Deploy the updated client and server together, or use `npm run dev` for a local check. The reset is a separate terminal command. Applying the patch and deploying the site leave existing questions in place.

## 2. Prepare the replacement

Unzip the subject package outside the repository. Each JSON covers Classes 11 and 12. Keep the JSON, review HTML and backups out of public folders.

| File | Class 11 | Class 12 | Chapters | Topics | Questions |
| --- | ---: | ---: | ---: | ---: | ---: |
| Physics.json | 1,985 | 2,419 | 30 | 255 | 4,404 |
| Chemistry.json | 1,964 | 2,242 | 31 | 284 | 4,206 |
| Botany.json | 1,710 | 1,523 | 21 | 200 | 3,233 |
| Zoology.json | 1,982 | 1,175 | 16 | 210 | 3,157 |
| **Full draft** | **7,641** | **7,359** | **98** | **949** | **15,000** |

These files contain the original draft. Browser exclusions from the earlier HTML stay in that browser's local storage. To curate the new files, open `Edurack-Subject-Review.html`, choose a subject, exclude rows, then use **Export subject JSON**. It includes the two classes and respects exclusions across chapters. The chapter export follows the active filters. Upload one version of each subject.

**Editorial review is still needed.** The 197 page-linked completions are part of a larger practice bank. Check the answer keys, solutions and figures before publication. The 179 topics in `Source-review.csv` need special attention, including 83 without a dedicated PDF. Row ranges refer to the original questions array for the named chapter. Counts change when you remove rows.

Test the replacement in staging first if possible. The admin UI compares the file against the active NEET syllabus. Verify that your database user can create the partial unique index used for subject imports. Keep a separate database snapshot if available.

## 3. Preview exactly what will be cleared

1. In **Admin → NEET Question Analytics → NCERT Line by Line**, save **Coming soon · beta testers only** with an empty email list. Save the previous settings privately for later. Pause team uploads, edits and active practice or Quick Mock sessions using this bank. Allow a minute for caches to expire.
2. Use the same trusted `MONGODB_URI` as your app. The script reads the current shell, then `.env.local`, then `.env`. Check for a shell value that overrides the file. Keep credentials private. The app explicitly selects the database `Edurack`.
3. Run the preview from the project root.

```powershell
node scripts/ncert-reset.mjs --include-progress
```

The preview makes no database changes. Check the host, database, class/subject breakdown and progress counts. The number of **old** questions can differ from 15,000. Stop if the target or count is unexpected.

The script selects `Edurack.questions` by the exact source `ncertLineByLine`. It stops on conflicting test or PYQ tags. The questions collection is shared with other content. Never drop it or clear it with an empty filter.

## 4. Clear the old bank

For a clean replacement, run the following command only when the preview is correct.

```powershell
node scripts/ncert-reset.mjs --apply --include-progress
```

Read the fresh counts, then type the exact confirmation shown. Press Enter at the prompt to cancel. **This removes the old NCERT questions and the student progress linked to their IDs** from `ncertProgress` and `practiceProgress`. The new rows get new IDs. Unrelated questions and progress, earlier orphaned progress, mock histories, accounts and syllabus entries are outside this operation.

For a questions-only reset, omit `--include-progress` from both commands. Old progress can still affect topic counts, and re-running the reset after the questions are gone cannot discover those old IDs. Choose the scope before confirming.

The script requires a transaction-capable MongoDB replica set or sharded cluster. It writes a private BSON backup and a manifest under `Edurack-NCERT-backups` in your home directory. In Windows Explorer open `%USERPROFILE%\Edurack-NCERT-backups`. Store these files securely because they may contain student information. The script checks the saved file hashes and counts before starting deletion, then compares each batch against the backup inside its transaction.

Each batch of up to 400 question IDs commits separately. If it stops, leave practice paused, retain every backup and run the preview again. Check the failure before resuming. A fresh run covers the remaining questions. If recovery is needed, restore the backup to an isolated database first. Check original IDs and counts before merging any records back. Reversing a Git patch cannot restore data.

## 5. Verify and import

```powershell
node scripts/ncert-reset.mjs
```

Confirm zero NCERT questions before uploading. Reload Admin. Go to **NCERT Line by Line → Upload by subject**.

1. Select one JSON, click **Validate file** and review the class totals, topics and chapter batches.
2. Click **Import** for that subject and keep the tab open. Run one import at a time. The existing chapter panel remains available for separate chapter work.
3. Repeat for each remaining subject. Skip the equivalent chapter files to avoid duplicates. Run the read-only command again to check the final totals. Validate each subject again if you want to verify that it has zero new rows.
4. Give only your reviewers beta access. Test several chapters from both classes, including MCQ and numeric answers, diagrams and progress. Allow a minute for cached counts. Restore the desired visibility when review is complete.

A subject is saved in batches. If the connection drops, validate the same file and resume. The subject importer skips matching rows in the same chapter. It stops if a matching question body has a different topic, answer, solution, type, class, options or difficulty. Resolve the conflict in the chapter manager. A changed question stem counts as a new question.

## File format

Use one subject per file, with a maximum size of 25 MB. Each chapter block has its own class string, exact chapter title and the existing array of chapter questions. Use the syllabus names exactly. Use the **Subject JSON format** example in Admin to see a full row.

```json
{
  "subject": "Physics",
  "chapters": [
    {
      "classLevel": "11",
      "chapter": "Units and Measurements",
      "questions": [
        {
          "topic": "Dimensions of Physical Quantities",
          "type": "integer",
          "body": "In the dimensional formula for force, what is the exponent of mass?",
          "correctAnswer": 1,
          "solution": "Force equals mass times acceleration. Acceleration has dimensions L T⁻², so force has dimensions M¹ L T⁻².",
          "difficulty": "Easy"
        }
      ]
    }
  ]
}
```

The client splits chapter rows into requests of at most 1,000 rows and approximately 1.5 MB of question data. The server verifies admin access and the syllabus on every batch. Each inserted question retains the existing NCERT source tag, topic sequence and non-PYQ flag. The partial unique index `ncert_subject_slot_v1` protects topic numbering among newly subject-imported documents.
