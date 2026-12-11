# Security Specifications for FluxoMed

## Data Invariants
1. A transfer record must belong to a authenticated user (`userId`).
2. Only the owner of a record can read or write it.
3. Timestamps (`createdAt`, `updatedAt`, etc.) must be server-validated where applicable.
4. Document IDs must be safe and within size limits.
5. Critical fields like `userId` and `createdAt` are immutable after creation.
6. Status transitions are controlled and only valid fields can be updated for each action.

## The Dirty Dozen Payloads (Rejection Tests)

1. **Identity Spoofing**: Attempt to create a record with a different `userId` than the authenticated user.
2. **Identity Spoofing (Update)**: Attempt to change the `userId` of an existing record.
3. **Malicious ID**: Attempt to create a document with a 2KB junk character string as ID.
4. **Shadow Update**: Attempt to inject an unauthorized field (e.g., `isAdmin: true`) during a status update.
5. **PII Breach**: Authenticated User A tries to 'get' a document belonging to User B.
6. **PII Collection Breach**: Authenticated User A tries to 'list' all documents (querying without `userId` filter).
7. **Timestamp Fraud**: Client provides a past date for `createdAt` instead of the server time.
8. **Immutable Breach**: Attempt to update the `createdAt` field after the document is established.
9. **Field Poisoning**: Updating a numeric field (if any) with a 1MB string or an invalid type.
10. **State Skipping**: Updating a terminal status (e.g., 'Concluído') to a non-terminal status (e.g., 'Pendente').
11. **Guest Write**: An unauthenticated user attempts to write to the `transfers` collection.
12. **Recursive Cost Attack**: A user attempts to list 10,000 documents by bypassing the `userId` filter (which the rules should catch).

## Test Runner (Draft Logic)
The implementation of `firestore.rules` will be verified against these patterns.
