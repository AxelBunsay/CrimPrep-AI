# Authentication and Ownership

## Identity

Server Components, Server Actions, Proxy, and route handlers use the Supabase SSR cookie client and verify identity with `auth.getUser()` or an equivalent server-verified call. Proxy performs optimistic redirects only; dashboard rendering and mutations independently recheck identity.

## Profile ownership

The `profiles.id` column is a foreign key to `auth.users.id`. RLS permits each authenticated user to read and update only their own row. A trigger creates one profile after auth-user creation and cannot be invoked by normal client users.

## Future private modules

Every future user-owned table must derive ownership from `auth.uid()` and include an owner or user foreign key. Client-supplied IDs must never be trusted to establish ownership. Private Storage objects must enforce authenticated owner paths.
