{{/*
Common labels
*/}}
{{- define "mycelium-empire.labels" -}}
app.kubernetes.io/name: mycelium-empire
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "mycelium-empire.selectorLabels" -}}
app.kubernetes.io/name: mycelium-empire
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Postgres connection URL
*/}}
{{- define "mycelium-empire.postgresUrl" -}}
{{- if .Values.postgres.enabled -}}
postgres://mycelium:$(POSTGRES_PASSWORD)@{{ .Release.Name }}-postgres:5432/mycelium
{{- else -}}
postgres://{{ .Values.postgres.external.username }}:$(POSTGRES_PASSWORD)@{{ .Values.postgres.external.host }}:{{ .Values.postgres.external.port }}/{{ .Values.postgres.external.database }}
{{- end -}}
{{- end }}

{{/*
NATS connection URL
*/}}
{{- define "mycelium-empire.natsUrl" -}}
{{- if .Values.nats.enabled -}}
nats://{{ .Release.Name }}-nats:4222
{{- else -}}
{{ .Values.nats.externalUrl | default "nats://localhost:4222" }}
{{- end -}}
{{- end }}
