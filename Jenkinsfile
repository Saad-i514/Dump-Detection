pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '15'))
        timeout(time: 25, unit: 'MINUTES')
    }

    environment {
        AWS_REGION     = 'ap-southeast-1'
        AWS_ACCOUNT_ID = '387030538614'
        ECR_REGISTRY   = "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
        BACKEND_REPO   = 'roadwatch-backend'
        FRONTEND_REPO  = 'roadwatch-frontend'
        APP_EC2_HOST   = credentials('app-ec2-host')
        APP_EC2_USER   = 'ubuntu'
    }

    stages {
        stage('1. Checkout Source Code') {
            steps {
                checkout scm
                script {
                    env.GIT_COMMIT_SHORT = sh(
                        script: 'git rev-parse --short HEAD',
                        returnStdout: true
                    ).trim()
                    env.IMAGE_TAG = "${env.BUILD_NUMBER}-${env.GIT_COMMIT_SHORT}"
                }
                echo "Building commit ${env.GIT_COMMIT_SHORT} with tag ${env.IMAGE_TAG}"
            }
        }

        stage('2. Install Dependencies') {
            steps {
                sh '''
                    set -euo pipefail
                    python3 -m venv .ci-venv
                    .ci-venv/bin/pip install --upgrade pip --quiet
                    .ci-venv/bin/pip install -r backend/requirements.txt --quiet
                '''
            }
        }

        stage('3. Run Tests') {
            steps {
                sh '''
                    set -euo pipefail
                    cd backend
                    ../.ci-venv/bin/python test_auth.py
                    ../.ci-venv/bin/python test_video_async.py
                    rm -f road_damage.db
                '''
            }
        }

        stage('4. Build Docker Image') {
            steps {
                sh '''
                    set -euo pipefail
                    docker build -t ${BACKEND_REPO}:${IMAGE_TAG} ./backend
                    docker build --build-arg NEXT_PUBLIC_API_BASE_URL=/ -t ${FRONTEND_REPO}:${IMAGE_TAG} ./frontend
                '''
            }
        }

        stage('5. Tag Docker Image') {
            steps {
                sh '''
                    set -euo pipefail
                    docker tag ${BACKEND_REPO}:${IMAGE_TAG} ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG}
                    docker tag ${BACKEND_REPO}:${IMAGE_TAG} ${ECR_REGISTRY}/${BACKEND_REPO}:latest
                    docker tag ${FRONTEND_REPO}:${IMAGE_TAG} ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}
                    docker tag ${FRONTEND_REPO}:${IMAGE_TAG} ${ECR_REGISTRY}/${FRONTEND_REPO}:latest
                '''
            }
        }

        stage('6. Authenticate with AWS ECR') {
            steps {
                sh '''
                    set -euo pipefail
                    aws ecr get-login-password --region ${AWS_REGION} \
                      | docker login --username AWS --password-stdin ${ECR_REGISTRY}
                '''
            }
        }

        stage('7. Push Docker Image to ECR') {
            steps {
                sh '''
                    set -euo pipefail
                    docker push ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG}
                    docker push ${ECR_REGISTRY}/${BACKEND_REPO}:latest
                    docker push ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}
                    docker push ${ECR_REGISTRY}/${FRONTEND_REPO}:latest
                '''
            }
        }

        stage('8. Connect to Application EC2') {
            steps {
                sshagent(credentials: ['app-ec2-ssh-key']) {
                    sh '''
                        set -euo pipefail
                        SSH_OPTS="-o StrictHostKeyChecking=accept-new -o BatchMode=yes -o ConnectTimeout=15"
                        ssh ${SSH_OPTS} ${APP_EC2_USER}@${APP_EC2_HOST} "mkdir -p /opt/roadwatch/nginx && echo Connected to \$(hostname)"
                        scp ${SSH_OPTS} docker-compose.yml ${APP_EC2_USER}@${APP_EC2_HOST}:/opt/roadwatch/docker-compose.yml
                        scp ${SSH_OPTS} nginx/default.conf ${APP_EC2_USER}@${APP_EC2_HOST}:/opt/roadwatch/nginx/default.conf
                        scp ${SSH_OPTS} infra/aws-cicd/deploy-remote.sh ${APP_EC2_USER}@${APP_EC2_HOST}:/opt/roadwatch/deploy-remote.sh
                        ssh ${SSH_OPTS} ${APP_EC2_USER}@${APP_EC2_HOST} "chmod +x /opt/roadwatch/deploy-remote.sh"
                    '''
                }
            }
        }

        stage('9. Deploy the New Docker Image') {
            steps {
                sshagent(credentials: ['app-ec2-ssh-key']) {
                    sh '''
                        set -euo pipefail
                        SSH_OPTS="-o StrictHostKeyChecking=accept-new -o BatchMode=yes -o ConnectTimeout=15"
                        ssh ${SSH_OPTS} ${APP_EC2_USER}@${APP_EC2_HOST} \
                          "/opt/roadwatch/deploy-remote.sh ${AWS_REGION} ${ECR_REGISTRY} ${IMAGE_TAG}"
                    '''
                }
            }
        }

        stage('10. Health Check') {
            steps {
                sh '''
                    set -euo pipefail
                    curl -fsS "http://${APP_EC2_HOST}/nginx-health"
                    echo ""
                    curl -fsS "http://${APP_EC2_HOST}/api/v1/health" | grep -q '"healthy"'
                    curl -fsS -o /dev/null -w "Frontend HTTP %{http_code}\n" "http://${APP_EC2_HOST}/"
                '''
            }
        }

        stage('11. Deployment Verification') {
            steps {
                sshagent(credentials: ['app-ec2-ssh-key']) {
                    sh '''
                        set -euo pipefail
                        SSH_OPTS="-o StrictHostKeyChecking=accept-new -o BatchMode=yes -o ConnectTimeout=15"
                        ssh ${SSH_OPTS} ${APP_EC2_USER}@${APP_EC2_HOST} "
                            cd /opt/roadwatch &&
                            echo 'Current deployed tag:' \$(cat .current_tag) &&
                            docker compose --env-file .env --env-file .env.images ps
                        "
                    '''
                }
            }
        }
    }

    post {
        always {
            sh '''
                rm -rf .ci-venv
                docker image prune -f >/dev/null 2>&1 || true
            '''
        }
        success {
            echo "SUCCESS: Deployed tag ${env.IMAGE_TAG} to http://${env.APP_EC2_HOST}"
        }
        failure {
            echo "FAILURE: Pipeline failed for tag ${env.IMAGE_TAG}. Application EC2 automatically rolled back if deployment stage failed."
        }
    }
}
