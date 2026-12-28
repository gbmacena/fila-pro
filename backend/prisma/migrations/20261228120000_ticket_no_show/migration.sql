-- Sozinho no arquivo: o PostgreSQL não deixa usar um valor novo de enum na transação que o criou.
ALTER TYPE "Status" ADD VALUE 'NO_SHOW';
