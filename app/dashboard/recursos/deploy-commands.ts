// Comandos de despliegue de otros proyectos — solo texto para copiar y
// pegar en la propia terminal, esto no ejecuta nada en ningún servidor.
// Para agregar un proyecto nuevo, sumar un objeto a este array.
export type DeployCommand = {
  id: string;
  proyecto: string;
  comando: string;
  explicacion: string;
  // Función de bash para pegar en ~/.bashrc en un PC nuevo — define el
  // comando de arriba. Solo texto para copiar, nada se ejecuta desde acá.
  instalacion: string;
};

export const DEPLOY_COMMANDS: DeployCommand[] = [
  {
    id: "memoria-vintage",
    proyecto: "Memoria Vintage",
    comando: 'desplegar-mv "qué cambió"',
    explicacion:
      "Hace commit y push desde el PC, git pull en el servidor y reconstruye el contenedor memoria_vintage.",
    instalacion: `desplegar-mv() {
  if [ -z "$1" ]; then echo "Uso: desplegar-mv \\"qué cambió\\""; return 1; fi
  cd ~/Proyectos/"memoria vintage" || return 1
  git add . && git commit -m "$1" && git push || return 1
  ssh servidor "cd ~/servidor/memoria-vintage && git pull && cd ~/servidor/family-os && docker compose up -d --build memoria_vintage"
}`,
  },
];
