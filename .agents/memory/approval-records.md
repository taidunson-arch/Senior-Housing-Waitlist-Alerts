---
name: City/county approval records
description: Where local approval data can be read, and why it must be cross-checked for homeless set-asides
---
- The state's Housing Element Annual Progress Report data on data.ca.gov is the usable source (all counties, reported yearly, SQL API). The Legistar agenda API returned "Access Denied" for Sacramento and Yolo agencies; do not work around it.
- It has no homeless or age field. A project can look clean there while its tax credit filing sets units aside for homeless residents (seen with a Sacramento senior project).
**Why:** the user excludes any building with homeless set-asides.
**How to apply:** any new source without a homeless field should be checked against state tax credit filings.
