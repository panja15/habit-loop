FROM hashicorp/consul:1.21

USER root

RUN apk add --no-cache wget

COPY consul-start.sh /consul-start.sh

RUN chmod +x /consul-start.sh

ENTRYPOINT ["/consul-start.sh"]