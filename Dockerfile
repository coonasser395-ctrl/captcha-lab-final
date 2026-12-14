FROM node:20-alpine
WORKDIR /app

# تثبيت الاعتماديات أولاً لاستفادة الكاش
COPY package*.json ./
RUN npm ci --omit=dev

# نسخ بقية المشروع
COPY . .
RUN npm run build

# الخوادم على Render/Fly/الخوادم تمرّر المنفذ عبر متغير PORT
ENV PORT=3000
EXPOSE 3000

# اربط مجلد data_volume بالمسار /data على الاستضافة الدائمة ثم مرّر:
# DATA_DIR=/data  UPLOAD_DIR=/data/uploads
CMD ["node", "server.js"]
