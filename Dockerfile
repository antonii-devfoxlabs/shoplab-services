# One image for every service. docker-compose.yml picks the service each
# container runs. The services need Node.js and one package, pg, the
# cart's Postgres driver.
FROM node:24-alpine
WORKDIR /shoplab
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY packages packages
COPY services services
USER node
