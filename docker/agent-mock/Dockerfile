FROM alpine:3.20

RUN apk add --no-cache git curl bash

COPY mock-agent.sh /usr/local/bin/mock-agent
RUN chmod +x /usr/local/bin/mock-agent

WORKDIR /workspace

ENTRYPOINT ["mock-agent"]
