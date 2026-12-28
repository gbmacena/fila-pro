// Os testes e2e apagam contas e senhas. Só rodam em banco com "test" ou "e2e" no nome,
// informado na hora: o endereço do arquivo .env não vale, porque costuma ser o de uso diário.
module.exports = function checkDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('Informe DATABASE_URL com um banco só de testes.');
  }

  const name = decodeURIComponent(new URL(url).pathname.slice(1));
  if (!/test|e2e/i.test(name)) {
    throw new Error(
      `O banco "${name}" não parece ser de testes. O nome precisa conter "test" ou "e2e".`,
    );
  }
};

if (require.main === module) {
  try {
    module.exports();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
