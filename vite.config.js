export default {
  // En développement, l'API tourne à part : npm run server
  server: { proxy: { "/api": "http://localhost:8080" } }
};
