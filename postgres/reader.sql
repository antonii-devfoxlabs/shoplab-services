-- The role a test suite reads the database with (SV-15): it can read
-- every table the services make, and change none. Postgres runs this
-- file once, when it creates the database, before any service starts.
create role shoplab_reader login password 'shoplab_reader';

-- A query that runs longer than this is stopped, so a slow query from a
-- test cannot hold the database the shop needs
alter role shoplab_reader set statement_timeout = '5s';

grant connect on database shoplab to shoplab_reader;
grant usage on schema public to shoplab_reader;

-- The services make their tables later, as the user shoplab. Each table
-- shoplab makes from now on can be read by the reader, and nothing more:
-- no insert, update or delete
alter default privileges for role shoplab in schema public
  grant select on tables to shoplab_reader;
