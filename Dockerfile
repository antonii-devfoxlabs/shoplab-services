# One image for every service: they need only Node.js, no packages.
# docker-compose.yml picks the service each container runs.
FROM node:24-alpine
WORKDIR /shoplab
COPY packages packages
COPY services services
USER node
