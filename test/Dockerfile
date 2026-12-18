FROM foundry-worker:1
COPY --chmod=755 docker-codex.mjs docker-mcp.mjs /opt/fixture/
ENV PATH="/opt/fixture:${PATH}"
USER root
RUN ln -s /opt/fixture/docker-codex.mjs /opt/fixture/codex
USER node
