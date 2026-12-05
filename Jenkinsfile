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
        K8S_NAMESPACE  = 'roadwatch'
        K8S_APP_URL    = credentials('k8s-app-url')
    }

    stages {
        stage('1. GitHub Checkout') {
            steps {
                checkout scm
                script {
                    env.GIT_COMMIT_SHORT = sh(
                        script: 'git rev-parse --short HEAD',
                        returnStdout: true
                    ).trim()
                    env.IMAGE_TAG = "${env.BUILD_NUMBER}-${env.GIT_COMMIT_SHORT}"
                    env.DEPLOY_STARTED = 'false'
                }
                echo "Building commit ${env.GIT_COMMIT_SHORT} with tag ${env.IMAGE_TAG}"
            }
        }

        stage('2. Dependency Installation') {
            steps {
                sh '''
                    set -eu
                    python3 -m venv .ci-venv
                    .ci-venv/bin/pip install --upgrade pip --quiet
                    .ci-venv/bin/pip install -r backend/requirements.txt --quiet
                '''
            }
        }

        stage('3. Code Quality Checks') {
            steps {
                sh '''
                    set -eu
                    .ci-venv/bin/python -m compileall -q backend/app
                    echo "Python bytecode & syntax checks passed."
                '''
            }
        }

        stage('4. Unit Testing') {
            steps {
                sh '''
                    set -eu
                    cd backend
                    ../.ci-venv/bin/python test_video_async.py
                    rm -f road_damage.db
                '''
            }
        }

        stage('5. Integration Testing') {
            steps {
                sh '''
                    set -eu
                    cd backend
                    ../.ci-venv/bin/python test_auth.py
                    rm -f road_damage.db
                '''
            }
        }

        stage('6. Docker Build') {
            steps {
                sh '''
                    set -eu
                    docker build -t ${BACKEND_REPO}:${IMAGE_TAG} ./backend
                    docker build --build-arg NEXT_PUBLIC_API_BASE_URL=/ -t ${FRONTEND_REPO}:${IMAGE_TAG} ./frontend
                '''
            }
        }

        stage('7. Docker Image Tagging') {
            steps {
                sh '''
                    set -eu
                    docker tag ${BACKEND_REPO}:${IMAGE_TAG} ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG}
                    docker tag ${BACKEND_REPO}:${IMAGE_TAG} ${ECR_REGISTRY}/${BACKEND_REPO}:latest
                    docker tag ${FRONTEND_REPO}:${IMAGE_TAG} ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}
                    docker tag ${FRONTEND_REPO}:${IMAGE_TAG} ${ECR_REGISTRY}/${FRONTEND_REPO}:latest
                '''
            }
        }

        stage('8. AWS ECR Authentication') {
            steps {
                sh '''
                    set -eu
                    aws ecr get-login-password --region ${AWS_REGION} \
                      | docker login --username AWS --password-stdin ${ECR_REGISTRY}
                '''
            }
        }

        stage('9. Push Docker Image to ECR') {
            steps {
                sh '''
                    set -eu
                    docker push ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG}
                    docker push ${ECR_REGISTRY}/${BACKEND_REPO}:latest
                    docker push ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}
                    docker push ${ECR_REGISTRY}/${FRONTEND_REPO}:latest
                '''
            }
        }

        stage('10. Kubernetes Deployment') {
            steps {
                script { env.DEPLOY_STARTED = 'true' }
                withCredentials([file(credentialsId: 'k8s-jenkins-kubeconfig', variable: 'KUBECONFIG')]) {
                    sh '''
                        set -eu
                        kubectl apply -f k8s/configmap.yaml
                        kubectl apply -f k8s/service.yaml
                        kubectl apply -f k8s/ingress.yaml
                        kubectl apply -f k8s/hpa.yaml
                        kubectl apply -f k8s/network-policy.yaml
                        kubectl apply -f k8s/deployment.yaml
                        kubectl -n ${K8S_NAMESPACE} set image deployment/roadwatch-backend \
                          backend=${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG}
                        kubectl -n ${K8S_NAMESPACE} set image deployment/roadwatch-frontend \
                          frontend=${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}
                        kubectl -n ${K8S_NAMESPACE} annotate deployment/roadwatch-backend \
                          kubernetes.io/change-cause="Jenkins build ${IMAGE_TAG}" --overwrite
                        kubectl -n ${K8S_NAMESPACE} annotate deployment/roadwatch-frontend \
                          kubernetes.io/change-cause="Jenkins build ${IMAGE_TAG}" --overwrite
                    '''
                }
            }
        }

        stage('11. Rollout Verification') {
            steps {
                withCredentials([file(credentialsId: 'k8s-jenkins-kubeconfig', variable: 'KUBECONFIG')]) {
                    sh '''
                        set -eu
                        kubectl -n ${K8S_NAMESPACE} rollout status deployment/roadwatch-backend --timeout=180s
                        kubectl -n ${K8S_NAMESPACE} rollout status deployment/roadwatch-frontend --timeout=180s
                        kubectl -n ${K8S_NAMESPACE} get pods -o wide
                    '''
                }
            }
        }

        stage('12. Application Health Check') {
            steps {
                sh '''
                    set -eu
                    for i in 1 2 3 4 5 6; do
                        if curl -fsS "${K8S_APP_URL}/api/v1/health" | grep -q '"healthy"' \
                           && curl -fsS -o /dev/null "${K8S_APP_URL}/"; then
                            echo "Kubernetes Application Health Check PASSED!"
                            exit 0
                        fi
                        echo "Waiting for Ingress health (${i}/6)..."
                        sleep 5
                    done
                    echo "ERROR: Application health check failed!" >&2
                    exit 1
                '''
            }
        }
    }

    post {
        failure {
            script {
                if (env.DEPLOY_STARTED == 'true') {
                    echo 'Stage 13: Deployment or health check failed — executing automatic Kubernetes rollback!'
                    withCredentials([file(credentialsId: 'k8s-jenkins-kubeconfig', variable: 'KUBECONFIG')]) {
                        sh '''
                            set -eu
                            kubectl -n ${K8S_NAMESPACE} rollout undo deployment/roadwatch-backend || true
                            kubectl -n ${K8S_NAMESPACE} rollout undo deployment/roadwatch-frontend || true
                            kubectl -n ${K8S_NAMESPACE} rollout status deployment/roadwatch-backend --timeout=120s || true
                            kubectl -n ${K8S_NAMESPACE} rollout status deployment/roadwatch-frontend --timeout=120s || true
                        '''
                    }
                }
            }
        }
        always {
            sh '''
                rm -rf .ci-venv
                docker image prune -f >/dev/null 2>&1 || true
            '''
        }
        success {
            echo "SUCCESS: Deployed tag ${env.IMAGE_TAG} to Kubernetes namespace ${env.K8S_NAMESPACE}"
        }
    }
}
